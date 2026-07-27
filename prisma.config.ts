import { defineConfig } from '@prisma/config';

export default defineConfig({
  schema: 'prisma/schema.prisma',
  datasource: {
    url: process.env.DATABASE_URL || 'postgresql://kpcmp_user:kpcmp_secure_password_dev@localhost:5432/kpcmp_db?schema=public',
  },
});
