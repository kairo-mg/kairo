FROM node:24-bookworm-slim

WORKDIR /app

# Activer pnpm
RUN corepack enable

# Copier les fichiers du projet
COPY . .

# Installer les dépendances du monorepo
RUN pnpm install --frozen-lockfile

# Port de Next.js
EXPOSE 3000

# Démarrer Next.js
CMD ["pnpm", "--filter", "@kairo/web", "dev", "--hostname", "0.0.0.0"]
