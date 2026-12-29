# Build from the game folder:  docker build -f server/Dockerfile -t drawn-ships .
FROM node:24-slim AS game
WORKDIR /game
COPY package.json package-lock.json ./
RUN npm ci
COPY tsconfig.json vite.config.ts index.html scan.html LICENSE ./
COPY public public
COPY src src
# The demo ends its campaign with the first sector. For all of it: --build-arg GAME=production
ARG GAME=demo
RUN npx vite build --mode $GAME

FROM python:3.14-slim
WORKDIR /game/server
COPY server/requirements.txt ./
RUN pip install --no-cache-dir -r requirements.txt
COPY server/*.py ./
COPY server/scanner scanner
COPY --from=game /game/dist /game/dist
RUN useradd --system ships && mkdir data && chown ships data
USER ships
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 SHIPS_PLAIN=1 SHIPS_HOST=0.0.0.0
EXPOSE 8600
HEALTHCHECK CMD python -c "import os, urllib.request as u; u.urlopen(f'http://127.0.0.1:{os.environ.get(\"SHIPS_PORT\") or 8600}/api/info', timeout=3)"
CMD ["python", "start.py"]
