# Publicar en npm

Se publica a mano desde una PC con sesión en npm. No hay workflow de GitHub Actions.

## Antes

1. Actualizá `main` y revisá que pase todo: `npm ci`, `npm run check`, `npm test`.
2. Elegí la versión. Mientras el proyecto esté en 0.x: `minor` si agrega funciones o rompe algo, `patch` si solo corrige.
3. En `CHANGELOG.md`, pasá lo de `[Unreleased]` a un título con la versión y la fecha.
4. Subí la versión en `package.json` y `package-lock.json` sin crear el tag todavía:

   ```bash
   npm version minor --no-git-tag-version
   ```

5. Commit `chore: release X.Y.Z`, pull request y merge.

## Publicar

Desde `main` ya actualizado:

```bash
npm whoami               # si falla, npm login
npm publish --dry-run    # revisá la lista de archivos
npm publish
```

`npm publish` compila solo (`prepublishOnly`). Con la verificación en dos pasos activada termina en `EOTP` y muestra un enlace: abrilo, aprobá y se completa. Ese paso lo tiene que hacer el dueño de la cuenta.

## Después

```bash
git tag vX.Y.Z && git push origin vX.Y.Z
npm view corne-cli version
npm install -g corne-cli@latest
corne --version
```

Si cambió la API de `corne serve`, revisá que [corne-web](https://github.com/flecherdev/corne-web) siga funcionando con la versión nueva.

## Problemas

- **`You cannot publish over the previously published versions`**: esa versión ya existe y npm no deja pisarla. Subí el número.
- **`EOTP`**: falta aprobar la verificación en dos pasos.
- **`E403` o `ENEEDAUTH`**: la sesión no es la del dueño del paquete, o no hay sesión. `npm login`.
