// Comando web: sirve la aplicación web (SPA) ya compilada y reenvía /api, /ws
// y /swagger a la API. Así el navegador habla con un solo origen y la API no
// queda expuesta directamente a la web.
//
//	WEB_ADDR=:3000  STATIC_DIR=../frontend/dist  API_URL=http://localhost:8080
package main

import (
	"crypto/rand"
	"encoding/hex"
	"log"
	"net/http"
	"net/http/httputil"
	"net/url"
	"os"
	"path"
	"path/filepath"
	"strings"
	"time"
)

func getEnv(key, def string) string {
	if v := os.Getenv(key); v != "" {
		return v
	}
	return def
}

// Política de contenido: solo se cargan scripts, estilos y fuentes del mismo
// origen, y la página no puede mostrarse dentro de un iframe.
const csp = "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; " +
	"font-src 'self'; connect-src 'self' ws: wss:; frame-ancestors 'none'; base-uri 'self'; form-action 'self'"

// Rutas que se reenvían a la API.
var proxiedPaths = []string{"/api/", "/ws", "/swagger/"}

func proxied(p string) bool {
	for _, x := range proxiedPaths {
		if strings.HasPrefix(p, x) {
			return true
		}
	}
	return false
}

// newID crea un identificador corto de 12 caracteres hexadecimales.
func newID() string {
	b := make([]byte, 6)
	rand.Read(b)
	return hex.EncodeToString(b)
}

func main() {
	addr := getEnv("WEB_ADDR", ":3000")
	dir := getEnv("STATIC_DIR", "../frontend/dist")
	target, err := url.Parse(getEnv("API_URL", "http://localhost:8080"))
	if err != nil {
		log.Fatalf("[web] API_URL inválida: %v", err)
	}

	// ReverseProxy también reenvía la conexión WebSocket de /ws y agrega
	// X-Forwarded-For, que la API usa para limitar los intentos de login.
	proxy := httputil.NewSingleHostReverseProxy(target)
	proxy.ErrorHandler = func(w http.ResponseWriter, r *http.Request, err error) {
		log.Printf("[web] la API no respondió a %s: %v", r.URL.Path, err)
		http.Error(w, `{"error":"la API no está disponible"}`, http.StatusBadGateway)
	}

	files := http.FileServer(http.Dir(dir))
	mux := http.NewServeMux()
	for _, p := range proxiedPaths {
		mux.Handle(p, proxy)
	}
	mux.HandleFunc("/", func(w http.ResponseWriter, r *http.Request) {
		h := w.Header()
		h.Set("Content-Security-Policy", csp)
		h.Set("X-Content-Type-Options", "nosniff")
		h.Set("Referrer-Policy", "no-referrer")
		clean := path.Clean(r.URL.Path)
		if strings.HasPrefix(clean, "/assets/") {
			// Los archivos de assets llevan un hash en el nombre: se pueden guardar un año.
			h.Set("Cache-Control", "public, max-age=31536000, immutable")
			files.ServeHTTP(w, r)
			return
		}
		if _, err := os.Stat(filepath.Join(dir, filepath.FromSlash(clean))); err == nil && clean != "/" {
			files.ServeHTTP(w, r)
			return
		}
		// Cualquier otra ruta (/colegios, /cluster...) la resuelve React Router.
		h.Set("Cache-Control", "no-cache")
		http.ServeFile(w, r, filepath.Join(dir, "index.html"))
	})

	srv := &http.Server{
		Addr:              addr,
		ReadHeaderTimeout: 10 * time.Second,
		Handler: http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			start := time.Now()
			// Las peticiones a la API llevan un X-Request-ID creado aquí. La API
			// lo reutiliza y lo pasa a los nodos, así una consulta se sigue en
			// los logs de ui, api y nodos con el mismo id.
			id := ""
			if proxied(r.URL.Path) {
				id = r.Header.Get("X-Request-ID")
				if id == "" {
					id = newID()
					r.Header.Set("X-Request-ID", id)
				}
			}
			mux.ServeHTTP(w, r)
			if strings.HasPrefix(r.URL.Path, "/assets/") {
				return
			}
			ms := float64(time.Since(start).Microseconds()) / 1000
			if id != "" {
				log.Printf("[web] %s %s %.1fms id=%s", r.Method, r.URL.Path, ms, id)
			} else {
				log.Printf("[web] %s %s %.1fms", r.Method, r.URL.Path, ms)
			}
		}),
	}
	log.Printf("[web] sirviendo %s en %s, API en %s", dir, addr, target)
	log.Fatal(srv.ListenAndServe())
}
