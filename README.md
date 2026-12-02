# KNOWAGE Server Frontend

## Project setup

```
npm install
```

### Local environment variables

Create an **.env.local** file in the project root and set the following properties depending on your environment:

-   VITE_API_URL=http://localhost:8080

To proxy AI requests through the local development server, add the following to
**.env.local**, using the same base URL as the `KNOWAGE.AI.URL` configuration:

```env
VITE_AI_PROXY_TARGET=https://your-ai-server.example/enggptdata
```

Restart Vite after changing local environment variables. Matching AI requests use
the same-origin `/knowage-ai` proxy in development only; production builds and the
shared Knowage configuration remain unchanged. The local environment file is ignored by Git.

### Compiles and hot-reloads for development

```
npm run dev
```

### Compiles and minifies for production

```
npm run build
```

### Jest Unit-tests

```
npm run test:unit
```

## Project Structure (src)

```
.
├── assets
│   └── ...
├── components
│   ├── knMenu
│   │   ├── KnMenu.spec.js
│   │   ├── KnMenu.vue
│   │   └── KnMenuItem.vue
│   └── ...
├── helpers
├── i18n
│   ├── en_BG.json
│   ├── it_IT.json
│   └── ...
├── modules
│   ├── managers
│   │   ├── galleryManagement
│   │   │   ├── GalleryManagement.routes.js
│   │   │   ├── GalleryManagement.spec.js
│   │   │   └── GalleryManagement.vue
│   │   └── managers.routes.js
│   └── ...
│   └── shared
│       ├── 404.vue
│       └── IframeRenderer.vue
├── App.i18n.js
├── App.routes.js
├── App.spec.js
├── App.store.js
├── App.vue
├── main.ts
```

## Translation contribution

If you are interested in translating KNOWAGE in one of the languages not available at the moment you can follow [this guide](/src/i18n/readme.md)

