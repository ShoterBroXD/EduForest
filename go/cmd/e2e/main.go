// Comando e2e: prueba de punta a punta de EduForest con el sistema levantado
// en Docker Compose. Recorre el ciclo completo paso a paso:
//
//	UI → API (seguridad, login) → clúster → entrenamiento con progreso por
//	WebSocket → MongoDB → impacto → predicción en los nodos → caché Redis
//
// Cada paso queda como PASA o FALLA con su tiempo y su X-Request-ID. Al final
// junta la evidencia de cada componente (logs de ui, api y nodos, documento de
// MongoDB y claves de Redis) en una carpeta, filtrada por el id del
// entrenamiento y por los X-Request-ID de cada paso.
//
// Uso, desde la carpeta go/ con el compose levantado:
//
//	go run ./cmd/e2e
//	go run ./cmd/e2e -caida nodo3      apaga nodo3 a mitad del entrenamiento (usa 400 árboles
//	                                   para que el entrenamiento dure lo suficiente)
package main

import (
	"bytes"
	"context"
	"encoding/json"
	"flag"
	"fmt"
	"io"
	"log"
	"net/http"
	"net/url"
	"os"
	"os/exec"
	"path/filepath"
	"sort"
	"strings"
	"sync"
	"time"

	"github.com/gorilla/websocket"
)

type paso struct {
	Num        int
	Nombre     string
	Componente string
	OK         bool
	Ms         float64
	ReqID      string
	Detalle    string
}

type prueba struct {
	api, ui    string
	token      string
	client     *http.Client
	pasos      []paso
	reqIDs     []string
	inicio     time.Time
	entrenamID string
}

type respuesta struct {
	status int
	header http.Header
	body   []byte
	ms     float64
}

func main() {
	apiURL := flag.String("api", "http://localhost:8080", "URL de la API")
	uiURL := flag.String("ui", "http://localhost:3000", "URL de la interfaz web; vacío para omitir")
	usuario := flag.String("usuario", "admin", "usuario administrador")
	clave := flag.String("clave", "admin123", "clave del administrador")
	objetivo := flag.String("objetivo", "riesgo", "riesgo o logro")
	arboles := flag.Int("arboles", 40, "árboles del entrenamiento de prueba")
	modo := flag.String("modo", "sharding", "sharding o replicado")
	caida := flag.String("caida", "", "servicio de Compose a detener durante el entrenamiento, por ejemplo nodo3")
	evidencias := flag.String("evidencias", "../evidencias/e2e", "carpeta donde se guarda la evidencia")
	compose := flag.String("compose", "../docker-compose.yml", "archivo de Docker Compose para leer logs")
	conDocker := flag.Bool("docker", true, "juntar logs de cada contenedor con docker compose")
	flag.Parse()
	// Con 40 árboles el entrenamiento dura menos de un segundo y el nodo
	// alcanza a terminar antes de que Docker lo apague. Para la prueba de
	// caída se usan 400 árboles, salvo que se indique otro valor.
	if *caida != "" {
		dado := false
		flag.Visit(func(f *flag.Flag) { dado = dado || f.Name == "arboles" })
		if !dado {
			*arboles = 400
		}
	}

	p := &prueba{
		api: strings.TrimRight(*apiURL, "/"), ui: strings.TrimRight(*uiURL, "/"),
		client: &http.Client{Timeout: 30 * time.Second}, inicio: time.Now(),
	}
	fmt.Printf("Prueba de punta a punta de EduForest, %s\nAPI %s, UI %s\n\n", p.inicio.Format("2006-01-02 15:04:05"), p.api, p.ui)

	// 1 y 2. La interfaz sirve la SPA y reenvía la API.
	if p.ui != "" {
		r, err := p.do("GET", p.ui+"/", nil, "", nil)
		p.registrar("La UI sirve la SPA", "ui", r, err, func() (bool, string) {
			csp := r.header.Get("Content-Security-Policy")
			return r.status == 200 && strings.Contains(string(r.body), `id="root"`) && csp != "",
				fmt.Sprintf("HTTP %d, index.html con #root, CSP: %q", r.status, recortar(csp, 60))
		})
		r, err = p.do("GET", p.ui+"/api/salud", nil, "", nil)
		p.registrar("La UI reenvía /api a la API", "ui → api", r, err, func() (bool, string) {
			return r.status == 200, fmt.Sprintf("HTTP %d: %s", r.status, recortar(string(r.body), 80))
		})
	}

	// 3. Seguridad: sin token no hay datos.
	r, err := p.do("GET", p.api+"/api/cluster", nil, "", nil)
	p.registrar("Rechaza peticiones sin token", "api", r, err, func() (bool, string) {
		return r.status == 401, fmt.Sprintf("HTTP %d sin cabecera Authorization", r.status)
	})

	// 4. Seguridad: CORS solo para los orígenes permitidos.
	r, err = p.do("GET", p.api+"/api/salud", nil, "", map[string]string{"Origin": "http://sitio-ajeno.example"})
	r2, err2 := p.do("GET", p.api+"/api/salud", nil, "", map[string]string{"Origin": "http://localhost:3000"})
	if err == nil {
		err = err2
	}
	p.registrar("CORS solo acepta la UI", "api", r2, err, func() (bool, string) {
		ajeno := r.header.Get("Access-Control-Allow-Origin")
		propio := r2.header.Get("Access-Control-Allow-Origin")
		return ajeno == "" && propio == "http://localhost:3000",
			fmt.Sprintf("origen ajeno: %q, origen de la UI: %q", ajeno, propio)
	})

	// 5. Login con JWT.
	body, _ := json.Marshal(map[string]string{"usuario": *usuario, "clave": *clave})
	r, err = p.do("POST", p.api+"/api/auth/login", body, "", nil)
	var login struct {
		Token string `json:"token"`
		Rol   string `json:"rol"`
	}
	p.registrar("Login con JWT", "api", r, err, func() (bool, string) {
		json.Unmarshal(r.body, &login)
		p.token = login.Token
		return r.status == 200 && login.Token != "", fmt.Sprintf("HTTP %d, rol %s, token de %d caracteres", r.status, login.Rol, len(login.Token))
	})
	if p.token == "" {
		p.terminar(*evidencias, *compose, *conDocker)
		return
	}

	// 6. Estado del clúster.
	r, err = p.do("GET", p.api+"/api/cluster", nil, p.token, nil)
	var cl struct {
		Activos int `json:"activos"`
		Nodos   []struct {
			Direccion string  `json:"direccion"`
			Activo    bool    `json:"activo"`
			Latencia  float64 `json:"latencia_ms"`
		} `json:"nodos"`
	}
	p.registrar("Nodos del clúster responden PING", "api → nodos", r, err, func() (bool, string) {
		json.Unmarshal(r.body, &cl)
		var partes []string
		for _, n := range cl.Nodos {
			partes = append(partes, fmt.Sprintf("%s %.1f ms", n.Direccion, n.Latencia))
		}
		return r.status == 200 && cl.Activos == len(cl.Nodos) && cl.Activos > 0,
			fmt.Sprintf("%d de %d activos: %s", cl.Activos, len(cl.Nodos), strings.Join(partes, ", "))
	})

	// 7. WebSocket, por la UI si está disponible para probar también el proxy.
	base := p.api
	if p.ui != "" {
		base = p.ui
	}
	wsURL := strings.Replace(base, "http", "ws", 1) + "/ws?token=" + url.QueryEscape(p.token)
	t0 := time.Now()
	ws, _, err := websocket.DefaultDialer.Dial(wsURL, nil)
	p.agregar(paso{Nombre: "WebSocket conectado", Componente: "ui → api", OK: err == nil, Ms: ms(t0),
		Detalle: siError(err, "conectado a "+strings.Split(wsURL, "?")[0])})
	eventos := make(chan map[string]any, 1024)
	if ws != nil {
		defer ws.Close()
		go func() {
			defer close(eventos)
			for {
				var m map[string]any
				if err := ws.ReadJSON(&m); err != nil {
					return
				}
				eventos <- m
			}
		}()
	}

	// 8. Inicia el entrenamiento.
	body, _ = json.Marshal(map[string]any{"objetivo": *objetivo, "modo": *modo, "arboles": *arboles})
	r, err = p.do("POST", p.api+"/api/entrenamientos", body, p.token, nil)
	var ini struct {
		ID string `json:"id"`
	}
	p.registrar("Entrenamiento iniciado", "api", r, err, func() (bool, string) {
		json.Unmarshal(r.body, &ini)
		p.entrenamID = ini.ID
		return r.status == 202 && ini.ID != "", fmt.Sprintf("HTTP %d, id %s, %d árboles en modo %s", r.status, ini.ID, *arboles, *modo)
	})
	if p.entrenamID == "" {
		p.terminar(*evidencias, *compose, *conDocker)
		return
	}

	// 9. Sigue el progreso por WebSocket hasta el evento de fin.
	t0 = time.Now()
	porTipo := map[string]int{}
	nodosVistos := map[string]bool{}
	estadoFin := ""
	var detenerUna sync.Once
	apagado := make(chan struct{})
	limite := time.After(15 * time.Minute)
seguir:
	for {
		select {
		case m, ok := <-eventos:
			if !ok {
				break seguir
			}
			if m["id"] != p.entrenamID {
				continue
			}
			tipo, _ := m["tipo"].(string)
			porTipo[tipo]++
			if ev, ok := m["evento"].(map[string]any); ok {
				if n, _ := ev["nodo"].(string); n != "" {
					nodosVistos[n] = true
				}
			}
			if tipo == "progreso" && *caida != "" {
				detenerUna.Do(func() {
					// kill corta el proceso al instante; stop espera hasta 10 s.
					fmt.Printf("    apagando %s durante el entrenamiento...\n", *caida)
					go func() {
						p.docker(*compose, "kill", *caida)
						close(apagado)
					}()
				})
			}
			if tipo == "entrenamiento_fin" {
				estadoFin, _ = m["estado"].(string)
				break seguir
			}
		case <-limite:
			break seguir
		}
	}
	p.agregar(paso{Nombre: "Progreso en vivo por WebSocket", Componente: "nodos → api → ui", Ms: ms(t0),
		OK:      porTipo["progreso"] > 0 && estadoFin == "completado",
		Detalle: fmt.Sprintf("%d eventos de progreso de %d nodos, eventos %s, fin: %s", porTipo["progreso"], len(nodosVistos), resumenTipos(porTipo), estadoFin)})

	// 10. El entrenamiento quedó guardado en MongoDB con sus métricas.
	r, err = p.do("GET", p.api+"/api/entrenamientos/"+p.entrenamID, nil, p.token, nil)
	var ent struct {
		Estado      string  `json:"estado"`
		Reasignados int     `json:"arboles_reasignados"`
		TotalMs     float64 `json:"total_ms"`
		FilasEntren int     `json:"filas_entrenamiento"`
		Metricas    struct {
			F1  float64 `json:"f1_macro"`
			Bal float64 `json:"exactitud_balanceada"`
		} `json:"metricas"`
		Reportes []struct {
			Nodo    string `json:"nodo"`
			Filas   int    `json:"filas"`
			Arboles int    `json:"arboles"`
			Fallo   string `json:"fallo"`
		} `json:"reportes"`
	}
	p.registrar("Entrenamiento guardado con métricas", "api → mongo", r, err, func() (bool, string) {
		json.Unmarshal(r.body, &ent)
		total, filas := 0, 0
		for _, rep := range ent.Reportes {
			total += rep.Arboles
			if rep.Fallo == "" {
				filas += rep.Filas
			}
		}
		return ent.Estado == "completado" && total == *arboles,
			fmt.Sprintf("estado %s, F1 macro %.3f, exactitud balanceada %.3f, %d árboles de %d nodos, %d reasignados, %.1f s",
				ent.Estado, ent.Metricas.F1, ent.Metricas.Bal, total, len(ent.Reportes), ent.Reasignados, ent.TotalMs/1000)
	})

	if *caida != "" {
		p.agregar(paso{Nombre: "Tolerancia a la caída de " + *caida, Componente: "api → nodos",
			OK:      porTipo["nodo_caido"] > 0 || ent.Reasignados > 0,
			Detalle: fmt.Sprintf("%d eventos nodo_caido, %d árboles reasignados", porTipo["nodo_caido"], ent.Reasignados)})
		select {
		case <-apagado:
		case <-time.After(30 * time.Second):
		}
		p.docker(*compose, "start", *caida)
		fmt.Printf("    %s encendido de nuevo\n", *caida)
	}

	// 11. Impacto social calculado con el nuevo modelo.
	r, err = p.do("GET", p.api+"/api/impacto?objetivo="+*objetivo, nil, p.token, nil)
	p.registrar("Impacto social del nuevo modelo", "api → redis", r, err, func() (bool, string) {
		var imp struct {
			ModeloID string `json:"modelo_id"`
			Reales   int    `json:"alumnos_alta_reales"`
			Curva    []struct {
				Pct    float64 `json:"pct_colegios"`
				Modelo float64 `json:"pct_modelo"`
				Tamano float64 `json:"pct_por_tamano"`
			} `json:"curva"`
		}
		json.Unmarshal(r.body, &imp)
		d := fmt.Sprintf("modelo %s, caché %s", imp.ModeloID, r.header.Get("X-Cache"))
		for _, c := range imp.Curva {
			if c.Pct == 10 {
				d += fmt.Sprintf(", visitando el 10%% de colegios se llega al %.1f%% de %d alumnos en riesgo alto (por tamaño %.1f%%)", c.Modelo, imp.Reales, c.Tamano)
			}
		}
		return r.status == 200 && imp.ModeloID == p.entrenamID, d
	})

	// 12 y 13. Predicción: primero votan los nodos, luego responde Redis.
	// Va por la UI, como la haría el navegador, para que el mismo X-Request-ID
	// aparezca en los logs de ui, api y de cada nodo.
	pred := p.cuerpoPrediccion(*objetivo)
	for i, esperado := range []string{"cluster", "cache"} {
		r, err = p.do("POST", base+"/api/predicciones", pred, p.token, nil)
		nombre := []string{"Predicción votada por los nodos", "Misma predicción desde Redis"}[i]
		comp := []string{"ui → api → nodos", "ui → api → redis"}[i]
		p.registrar(nombre, comp, r, err, func() (bool, string) {
			var pr struct {
				Etiqueta string  `json:"etiqueta"`
				Fuente   string  `json:"fuente"`
				Votos    []int   `json:"votos"`
				Lat      float64 `json:"latencia_ms"`
			}
			json.Unmarshal(r.body, &pr)
			return r.status == 200 && pr.Fuente == esperado,
				fmt.Sprintf("%s, fuente %s, votos %v, %.2f ms dentro de la API", pr.Etiqueta, pr.Fuente, pr.Votos, pr.Lat)
		})
	}

	// 14 y 15. Ranking: la primera vez desde MongoDB, la segunda desde Redis.
	var primero struct {
		CodMod int    `json:"cod_mod"`
		Nombre string `json:"nombre"`
	}
	for i, esperado := range []string{"MISS", "HIT"} {
		r, err = p.do("GET", fmt.Sprintf("%s/api/colegios?objetivo=%s&limite=7", p.api, *objetivo), nil, p.token, nil)
		nombre := []string{"Ranking leído de MongoDB", "Ranking servido por Redis"}[i]
		comp := []string{"api → mongo", "api → redis"}[i]
		p.registrar(nombre, comp, r, err, func() (bool, string) {
			var cs []struct {
				CodMod int    `json:"cod_mod"`
				Nombre string `json:"nombre"`
			}
			json.Unmarshal(r.body, &cs)
			if len(cs) > 0 {
				primero.CodMod, primero.Nombre = cs[0].CodMod, cs[0].Nombre
			}
			return r.status == 200 && r.header.Get("X-Cache") == esperado && len(cs) > 0,
				fmt.Sprintf("X-Cache %s, %d colegios, primero %s", r.header.Get("X-Cache"), len(cs), primero.Nombre)
		})
	}

	// 16. Ficha de un colegio.
	if primero.CodMod != 0 {
		r, err = p.do("GET", fmt.Sprintf("%s/api/colegios/%d?objetivo=%s", p.api, primero.CodMod, *objetivo), nil, p.token, nil)
		p.registrar("Ficha del primer colegio", "api", r, err, func() (bool, string) {
			return r.status == 200, fmt.Sprintf("HTTP %d, código modular %d, caché %s", r.status, primero.CodMod, r.header.Get("X-Cache"))
		})
	}

	// 17. El evento quedó en los logs del sistema.
	r, err = p.do("GET", p.api+"/api/logs?limite=50", nil, p.token, nil)
	p.registrar("Eventos en los logs del sistema", "api → mongo", r, err, func() (bool, string) {
		n := strings.Count(string(r.body), p.entrenamID)
		return r.status == 200 && n >= 2, fmt.Sprintf("%d eventos mencionan %s", n, p.entrenamID)
	})

	p.terminar(*evidencias, *compose, *conDocker)
}

// do hace una petición, mide el tiempo y guarda el X-Request-ID de la respuesta.
func (p *prueba) do(method, u string, body []byte, token string, headers map[string]string) (respuesta, error) {
	req, err := http.NewRequest(method, u, bytes.NewReader(body))
	if err != nil {
		return respuesta{}, err
	}
	if body != nil {
		req.Header.Set("Content-Type", "application/json")
	}
	if token != "" {
		req.Header.Set("Authorization", "Bearer "+token)
	}
	for k, v := range headers {
		req.Header.Set(k, v)
	}
	t0 := time.Now()
	resp, err := p.client.Do(req)
	if err != nil {
		return respuesta{}, err
	}
	defer resp.Body.Close()
	b, _ := io.ReadAll(resp.Body)
	return respuesta{status: resp.StatusCode, header: resp.Header, body: b, ms: ms(t0)}, nil
}

// registrar evalúa un paso HTTP y lo agrega con su tiempo y su X-Request-ID.
func (p *prueba) registrar(nombre, componente string, r respuesta, err error, check func() (bool, string)) {
	ps := paso{Nombre: nombre, Componente: componente, Ms: r.ms}
	if err != nil {
		ps.Detalle = err.Error()
	} else {
		ps.OK, ps.Detalle = check()
		ps.ReqID = r.header.Get("X-Request-ID")
	}
	p.agregar(ps)
}

func (p *prueba) agregar(ps paso) {
	ps.Num = len(p.pasos) + 1
	p.pasos = append(p.pasos, ps)
	if ps.ReqID != "" {
		p.reqIDs = append(p.reqIDs, ps.ReqID)
	}
	estado := "PASA "
	if !ps.OK {
		estado = "FALLA"
	}
	id := ""
	if ps.ReqID != "" {
		id = " id=" + ps.ReqID
	}
	fmt.Printf("%2d. [%s] %-38s %-16s %8.1f ms%s\n    %s\n", ps.Num, estado, ps.Nombre, ps.Componente, ps.Ms, id, ps.Detalle)
}

// cuerpoPrediccion arma un grupo con la mediana de cada variable y un
// tamaño de grupo que depende de la hora, para no repetir una consulta vieja.
func (p *prueba) cuerpoPrediccion(objetivo string) []byte {
	vars := map[string]float64{}
	r, err := p.do("GET", p.api+"/api/variables?objetivo="+objetivo, nil, p.token, nil)
	if err == nil {
		var vs []struct {
			Nombre  string  `json:"nombre"`
			Mediana float64 `json:"mediana"`
		}
		json.Unmarshal(r.body, &vs)
		for _, v := range vs {
			vars[v.Nombre] = v.Mediana
		}
	}
	vars["alumnos_grupo"] = float64(10 + time.Now().Second())
	b, _ := json.Marshal(map[string]any{"objetivo": objetivo, "variables": vars})
	return b
}

// terminar imprime el resumen, junta la evidencia y escribe el informe.
func (p *prueba) terminar(dir, compose string, conDocker bool) {
	pasa := 0
	for _, ps := range p.pasos {
		if ps.OK {
			pasa++
		}
	}
	fmt.Printf("\nResultado: %d de %d pasos pasan en %.1f s\n", pasa, len(p.pasos), time.Since(p.inicio).Seconds())

	carpeta := dir
	if p.entrenamID != "" {
		carpeta = filepath.Join(dir, p.entrenamID)
	}
	if err := os.MkdirAll(carpeta, 0o755); err != nil {
		log.Printf("no se pudo crear %s: %v", carpeta, err)
		return
	}
	var ev strings.Builder
	if conDocker {
		ev.WriteString(p.juntarEvidencia(carpeta, compose))
	}
	informe := p.informe(pasa, ev.String())
	ruta := filepath.Join(carpeta, "informe.md")
	if err := os.WriteFile(ruta, []byte(informe), 0o644); err != nil {
		log.Printf("no se pudo escribir %s: %v", ruta, err)
		return
	}
	fmt.Printf("Evidencia guardada en %s\n", carpeta)
	if pasa != len(p.pasos) {
		os.Exit(1)
	}
}

// juntarEvidencia guarda los logs de cada contenedor desde el inicio de la
// prueba y extrae las líneas que mencionan el entrenamiento o un X-Request-ID.
func (p *prueba) juntarEvidencia(carpeta, compose string) string {
	var sb strings.Builder
	desde := p.inicio.Add(-2 * time.Second).Format(time.RFC3339)
	claves := append([]string{}, p.reqIDs...)
	if p.entrenamID != "" {
		claves = append(claves, p.entrenamID)
	}
	for _, svc := range []string{"ui", "api", "nodo1", "nodo2", "nodo3", "nodo4"} {
		out, err := p.docker(compose, "logs", "--no-color", "--no-log-prefix", "--since", desde, svc)
		if err != nil {
			fmt.Printf("    no se pudieron leer los logs de %s: %v\n", svc, err)
			continue
		}
		os.WriteFile(filepath.Join(carpeta, svc+".log"), out, 0o644)
		var lineas []string
		for _, l := range strings.Split(string(out), "\n") {
			for _, k := range claves {
				if k != "" && strings.Contains(l, k) {
					lineas = append(lineas, l)
					break
				}
			}
		}
		fmt.Printf("    %s: %d líneas guardadas, %d relacionadas con la prueba\n", svc, strings.Count(string(out), "\n"), len(lineas))
		fmt.Fprintf(&sb, "\n### %s\n\n%d líneas relacionadas con la prueba. Log completo en `%s.log`.\n\n```\n%s\n```\n",
			svc, len(lineas), svc, strings.Join(ultimas(lineas, 12), "\n"))
	}

	if p.entrenamID != "" {
		consulta := fmt.Sprintf(`printjson(db.entrenamientos.findOne({_id: %q}, {importancia: 0, "metricas.matriz_confusion": 0}));`+
			`print("colegios: " + db.colegios.countDocuments({modelo_id: %q}))`, p.entrenamID, p.entrenamID)
		if out, err := p.docker(compose, "exec", "-T", "mongo", "mongosh", "eduforest", "--quiet", "--eval", consulta); err == nil {
			os.WriteFile(filepath.Join(carpeta, "mongo_entrenamiento.txt"), out, 0o644)
			fmt.Fprintf(&sb, "\n### mongo\n\nDocumento del entrenamiento en `mongo_entrenamiento.txt`.\n\n```\n%s\n```\n", recortar(string(out), 1500))
			fmt.Println("    mongo: documento del entrenamiento guardado")
		}
	}
	if out, err := p.docker(compose, "exec", "-T", "redis", "redis-cli", "--scan"); err == nil {
		claves := strings.Fields(string(out))
		sort.Strings(claves)
		os.WriteFile(filepath.Join(carpeta, "redis_claves.txt"), []byte(strings.Join(claves, "\n")+"\n"), 0o644)
		grupos := map[string]int{}
		for _, k := range claves {
			grupos[strings.SplitN(k, ":", 2)[0]]++
		}
		fmt.Fprintf(&sb, "\n### redis\n\n%d claves, por prefijo: %v. Lista en `redis_claves.txt`.\n", len(claves), grupos)
		fmt.Printf("    redis: %d claves guardadas\n", len(claves))
	}
	return sb.String()
}

func (p *prueba) informe(pasa int, evidencia string) string {
	var sb strings.Builder
	fmt.Fprintf(&sb, "# Prueba de punta a punta de EduForest\n\nFecha: %s. Entrenamiento: `%s`.\n\n", p.inicio.Format("2006-01-02 15:04:05"), p.entrenamID)
	fmt.Fprintf(&sb, "Resultado: %d de %d pasos pasan en %.1f s.\n\n", pasa, len(p.pasos), time.Since(p.inicio).Seconds())
	sb.WriteString("| # | Paso | Componentes | Resultado | ms | X-Request-ID | Detalle |\n|---|---|---|---|---|---|---|\n")
	for _, ps := range p.pasos {
		estado := "PASA"
		if !ps.OK {
			estado = "FALLA"
		}
		fmt.Fprintf(&sb, "| %d | %s | %s | %s | %.1f | %s | %s |\n", ps.Num, ps.Nombre, ps.Componente, estado, ps.Ms, ps.ReqID, strings.ReplaceAll(ps.Detalle, "|", "/"))
	}
	if evidencia != "" {
		sb.WriteString("\n## Evidencia por componente\n")
		sb.WriteString(evidencia)
	}
	return sb.String()
}

// docker ejecuta "docker compose -f <archivo> <args>" y devuelve la salida.
func (p *prueba) docker(compose string, args ...string) ([]byte, error) {
	ctx, cancel := context.WithTimeout(context.Background(), time.Minute)
	defer cancel()
	cmd := exec.CommandContext(ctx, "docker", append([]string{"compose", "-f", compose}, args...)...)
	return cmd.CombinedOutput()
}

func resumenTipos(m map[string]int) string {
	var partes []string
	for k, v := range m {
		partes = append(partes, fmt.Sprintf("%s=%d", k, v))
	}
	sort.Strings(partes)
	return strings.Join(partes, " ")
}

func ultimas(l []string, n int) []string {
	if len(l) > n {
		return l[len(l)-n:]
	}
	return l
}

func recortar(s string, n int) string {
	s = strings.TrimSpace(s)
	if len([]rune(s)) > n {
		return string([]rune(s)[:n]) + "..."
	}
	return s
}

func siError(err error, ok string) string {
	if err != nil {
		return err.Error()
	}
	return ok
}

func ms(t time.Time) float64 { return float64(time.Since(t).Microseconds()) / 1000 }
