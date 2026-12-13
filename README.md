# Calendario común

Calendario compartido de actividades con React, Flask, SQLite y Docker Compose. Cada persona crea una cuenta, ve las actividades de la comunidad y administra sus propios eventos. Las horas corresponden a Canarias.

La primera cuenta registrada tiene el rol de administrador. Puede editar y eliminar cualquier actividad desde el panel del día. Las ediciones conservan al organizador original. Al actualizar una instalación existente, el rol corresponde a la cuenta más antigua.

## Desarrollo

En la rama `dev`, desde la carpeta del proyecto:

```sh
git switch dev
docker compose up --build -d
```

Abre [el calendario local](http://localhost:8086). En este Mac, Compose reutiliza el volumen existente `calendario_agenda`, con las cuentas y actividades actuales. En otro equipo, el primer arranque crea una agenda vacía. Para conectar desde la red local, utiliza la IP del equipo y el puerto 8086.

## Producción

En el servidor, clona la rama `prod` y arranca el servicio desde la carpeta clonada:

```sh
git clone --branch prod https://github.com/ale-marrerocabrera/calendario-comun.git
cd calendario-comun
docker compose up --build -d
```

Configura un proxy HTTPS en el servidor que reenvíe las peticiones a `127.0.0.1:8087`. La rama de producción utiliza cookies seguras y su propio proyecto Compose, `calendario-prod`. SQLite crea las tablas y la clave de sesión en el volumen `calendario-prod_agenda` durante el primer arranque. Las cuentas y actividades se crean desde la aplicación.

## Abrir o cerrar el registro

Edita `config/registro.toml` en el equipo que ejecuta Docker Compose. Usa `registro_abierto = true` para permitir nuevas cuentas o `registro_abierto = false` para cerrar las altas. Guarda el archivo y recarga la pantalla de acceso. El servidor aplica el cambio al siguiente intento de registro y las cuentas existentes siguen pudiendo iniciar sesión.

## Mantenimiento

Usa `docker compose down` desde la rama correspondiente para detener ese entorno conservando sus datos. La opción `--volumes` elimina su base de datos. Para actualizar la aplicación en el servidor, ejecuta `git pull --ff-only` seguido de `docker compose up --build -d`. Al integrar cambios de desarrollo en producción, conserva en compose.yaml el nombre del proyecto, el puerto y las cookies de producción.

Si Docker Desktop muestra un error de permisos de lectura al compilar desde una ruta con tildes, puedes construir la imagen con `docker build -t calendario-calendario .` en desarrollo (o `docker build -t calendario-prod-calendario .` en producción) y arrancar con `docker compose up -d --no-build`.
