#!/bin/sh
set -eu

validate_origin() {
  name=$1
  origin=$2

  if ! printf '%s\n' "$origin" | grep -Eq '^https?://([A-Za-z0-9.-]+|\[[0-9A-Fa-f:]+\])(:[0-9]{1,5})?/?$'; then
    printf 'Invalid %s origin: %s\nExpected an http(s) URL containing a host and optional port only.\n' "$name" "$origin" >&2
    exit 1
  fi
}

PGAPI_ORIGIN=${PGAPI:-http://192.168.0.115:3000}
NOMINATIM_ORIGIN=${NOMINATIM:-http://192.168.0.115:8080}

validate_origin PGAPI "$PGAPI_ORIGIN"
validate_origin NOMINATIM "$NOMINATIM_ORIGIN"

export PGAPI_ORIGIN NOMINATIM_ORIGIN

config_file=/usr/local/apache2/htdocs/js/services/configService.js
envsubst '${PGAPI_ORIGIN} ${NOMINATIM_ORIGIN}' < "$config_file" > "${config_file}.tmp"
mv "${config_file}.tmp" "$config_file"

exec httpd-foreground
