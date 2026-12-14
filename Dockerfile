# The app on the server, with its service: see docs/deployment.md.
FROM node:24-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npx ng build

FROM node:24-alpine
WORKDIR /app
ENV NODE_ENV=production
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force
# The Infisical project's ID; it holds no secrets.
COPY .infisical.yaml ./
COPY server ./server
COPY --from=build /app/dist ./dist
USER node
CMD ["node", "server/serve.mjs"]
