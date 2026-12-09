FROM node:24-bookworm-slim
ENV NODE_ENV=production
WORKDIR /app
COPY vps/package.json vps/package-lock.json ./vps/
RUN npm --prefix vps ci --omit=dev --ignore-scripts && npm cache clean --force
COPY package.json ./
COPY rust/ ./rust/
COPY vps/ ./vps/
RUN node --input-type=module -e "import {verifyArtifacts} from './vps/artifacts.mjs'; await verifyArtifacts()"
USER node
EXPOSE 8787
CMD ["node", "vps/start.mjs"]
