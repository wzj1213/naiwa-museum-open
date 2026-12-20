FROM node:24-alpine
WORKDIR /museum
COPY --chown=node:node package.json serve.mjs warmup.mjs LICENSE NOTICE ./
COPY --chown=node:node licenses/ ./licenses/
COPY --chown=node:node src/ ./src/
COPY --chown=node:node server/ ./server/
COPY --chown=node:node node_modules/ ./node_modules/
COPY --chown=node:node web/ ./web/
ENV HOST=0.0.0.0 PORT=4179 NODE_ENV=production
USER node
EXPOSE 4179
CMD ["node","--max-old-space-size=192","serve.mjs"]
