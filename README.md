# Entre Nosotras

Una aplicación web estática para organizar un amigo secreto sin cuentas ni base de datos.

## Cómo funciona

- El sorteo se realiza localmente en el navegador usando aleatoriedad criptográfica.
- Cada invitación se cifra de forma independiente con AES-GCM.
- El resultado y la clave viajan en el fragmento (`#`) del enlace privado, que no se envía al servidor web.
- No se almacenan nombres ni resultados en una base de datos.

## Ejecutar localmente

```bash
npm start
```

Abre `http://localhost:4173`.

## Pruebas

```bash
npm test
npm run test:ui
```

La segunda prueba abre la aplicación directamente como archivo local en Chrome y valida el flujo completo de la interfaz.

## Publicación

Es un sitio estático. Se puede publicar gratuitamente en Vercel, Cloudflare Pages, Netlify o GitHub Pages, sin configurar variables de entorno.
