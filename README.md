# Mamba

Aplicación multiusuario desplegada en GitHub Pages y conectada a Supabase.

## Desarrollo local

1. Instala las dependencias: `npm install`.
2. Copia `.env.example` como `.env.local` y completa los valores públicos del proyecto.
3. Ejecuta `npm run dev`.
4. Abre `http://localhost:5173/Mamba/`.

## Base de datos

La migración inicial crea `profiles`, activa RLS y registra automáticamente a cada
usuario creado mediante Supabase Auth. Las variables para el cliente son públicas;
las credenciales de administración o la contraseña de PostgreSQL no deben usarse en
el frontend.

## Despliegue

GitHub Actions despliega `main` mediante GitHub Pages. El repositorio necesita las
variables `VITE_SUPABASE_URL` y `VITE_SUPABASE_PUBLISHABLE_KEY` configuradas en
**Settings > Secrets and variables > Actions > Variables**.

En Supabase Auth deben estar autorizados:

- `https://labohemelive.github.io/Mamba/`
- `http://localhost:5173/Mamba/`
