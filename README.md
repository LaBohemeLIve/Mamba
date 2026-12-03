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

### Migraciones desde terminal

La sesión de Supabase del proyecto está aislada mediante
`./scripts/supabase.sh`. El token se lee desde `.supabase-access-token`, un archivo
local ignorado por Git; no se modifica `~/.supabase` ni la autenticación global de
otros proyectos.

Comandos principales:

- Verificar conexión: `npm run supabase -- projects list`
- Crear una migración: `npm run supabase -- migration new nombre`
- Revisar cambios pendientes: `npm run supabase -- db push --dry-run`
- Aplicar migraciones: `npm run supabase -- db push`

El proyecto remoto ya está enlazado mediante `supabase/.temp` y usa el pooler
habilitado por Supabase. Si expira el token (actualmente el 10 de diciembre de
2026), genera uno nuevo limitado al proyecto Mamba y reemplaza únicamente
`.supabase-access-token`.

## Despliegue

GitHub Actions despliega `main` mediante GitHub Pages. El repositorio necesita las
variables `VITE_SUPABASE_URL` y `VITE_SUPABASE_PUBLISHABLE_KEY` configuradas en
**Settings > Secrets and variables > Actions > Variables**.

En Supabase Auth deben estar autorizados:

- `https://labohemelive.github.io/Mamba/`
- `http://localhost:5173/Mamba/`
