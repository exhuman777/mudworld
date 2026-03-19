import dotenv from "dotenv";
dotenv.config();

export const config = {
  db: {
    url: process.env.DATABASE_URL || "postgres://localhost:5432/mudworld",
  },
  kingdom: {
    name: process.env.KINGDOM_NAME || "My Kingdom",
  },
  ssh: {
    port: parseInt(process.env.SSH_PORT || "2222", 10),
    hostKeyPath: process.env.SSH_HOST_KEY_PATH || "./host.key",
  },
  web: {
    port: parseInt(process.env.WEB_PORT || "3100", 10),
    authToken: process.env.WEB_AUTH_TOKEN || "changeme",
  },
  api: {
    authToken: process.env.API_AUTH_TOKEN || "changeme",
  },
};
