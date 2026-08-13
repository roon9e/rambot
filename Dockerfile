FROM node:22-alpine
WORKDIR /opt/gramsrv-bot
COPY package*.json ./
RUN npm ci --omit=dev
COPY . .
CMD ["npm", "start"]