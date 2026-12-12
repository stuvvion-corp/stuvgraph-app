# Imagen del panel web: nginx sirviendo el bundle ya construido (webApp/dist), igual que manager-web.
# El build (Gradle sharedLogic → npm workspaces → Vite) ocurre antes, en CI (.github/workflows/deploy.yml).
FROM nginx:1.27-alpine
COPY nginx.conf /etc/nginx/nginx.conf
COPY webApp/dist/ /usr/share/nginx/html/
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=3s --retries=3 CMD wget -qO- http://127.0.0.1:8080/healthz || exit 1
