# CyberShield — Multi-Stage Production Dockerfile
# Targets:
#   - backend:  Hardened Node.js 22 Alpine Express API Server
#   - frontend: Nginx Alpine serving built React 19 SPA + reverse proxying /api

# ── Stage 1: Frontend Build ──────────────────────────────────────────────────
FROM node:22-alpine AS frontend-builder

WORKDIR /app

# Accept build-time API URL; defaults to empty string for relative same-origin reverse proxy
ARG VITE_API_BASE_URL=""
ENV VITE_API_BASE_URL=${VITE_API_BASE_URL}

COPY package.json package-lock.json ./
RUN npm ci

COPY index.html vite.config.js ./
COPY public ./public
COPY src ./src

RUN npm run build


# ── Stage 2: Frontend + Reverse Proxy Runtime (Nginx) ────────────────────────
FROM nginx:1.27-alpine AS frontend

# Remove default Nginx configuration
RUN rm -f /etc/nginx/conf.d/default.conf

# Copy production Nginx reverse proxy config
COPY nginx.conf /etc/nginx/conf.d/default.conf

# Copy compiled static React bundle from builder stage
COPY --from=frontend-builder /app/dist /usr/share/nginx/html

EXPOSE 80

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD wget -qO- http://127.0.0.1:80/ > /dev/null || exit 1

CMD ["nginx", "-g", "daemon off;"]


# ── Stage 3: Backend API Runtime (Node.js) ───────────────────────────────────
FROM node:22-alpine AS backend

WORKDIR /app/server

ENV NODE_ENV=production
ENV PORT=5000

# Install production-only dependencies
COPY server/package.json server/package-lock.json ./
RUN npm ci --omit=dev

# Copy backend source, migrations, and safe backup scripts
COPY server/src ./src
COPY server/scripts ./scripts

# Run as unprivileged non-root user for container security
RUN chown -R node:node /app/server
USER node

EXPOSE 5000

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD wget -qO- http://127.0.0.1:5000/api/health/ready > /dev/null || exit 1

CMD ["node", "src/index.js"]
