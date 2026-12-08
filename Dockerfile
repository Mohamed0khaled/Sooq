FROM node:20-alpine
WORKDIR /app
COPY package.json ./
COPY server.js ./
COPY public ./public
RUN mkdir -p data/uploads
ENV PORT=3000
EXPOSE 3000
CMD ["node", "server.js"]
