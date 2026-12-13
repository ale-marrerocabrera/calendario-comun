FROM node:22-alpine AS frontend
WORKDIR /src
COPY package*.json ./
RUN npm ci
COPY calendar.jsx .
RUN npx esbuild calendar.jsx --bundle --minify --outfile=app.js
FROM python:3.13-slim
WORKDIR /app
RUN pip install --no-cache-dir Flask==3.1.3 gunicorn==23.0.0 && useradd --system agenda && mkdir data && chown agenda data
COPY app.py .
COPY config config
COPY public public
COPY --from=frontend /src/app.js public/app.js
USER agenda
CMD ["gunicorn","--bind","0.0.0.0:8000","--threads","4","app:app"]
