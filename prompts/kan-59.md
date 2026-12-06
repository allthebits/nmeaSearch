# Change Specification: Serve QNAP CIFS Media in Docker

## Index

- [1. Purpose](#1-purpose)
- [2. Implementation Instructions](#2-implementation-instructions)
- [3. Git Project Scope](#3-git-project-scope)
- [4. Current Container Behavior](#4-current-behavior)
- [5. Security and Mounting Decision](#5-security-and-mounting-decision)
- [6. Recommended Design](#6-recommended-design)
- [7. Dockerfile Changes](#7-dockerfile-changes)
- [8. Entrypoint and Runtime Behavior](#8-entrypoint-and-runtime-behavior)
- [9. Credential Handling](#9-credential-handling)
- [10. Container Run and Restart](#10-container-run-and-restart)
- [11. Alternative Container-Managed CIFS Mount](#11-alternative-container-managed-cifs-mount)
- [12. Testing](#12-testing)
- [13. Compatibility and Documentation](#13-compatibility-and-documentation)
- [14. Completion Criteria](#14-completion-criteria)
- [15. Explicit Exclusions](#15-explicit-exclusions)

## 1. Purpose

Make files from:

```text
//qnap1/Multimedia
```

available to the nmeaSearch Apache container at:

```text
/mnt/wsl/media
```

The primary purpose is to allow browser-openable JPG URLs to be served by the
container without loading browser-blocked `file:///` resources.

The solution must:

1. Survive container stop and start.
2. Avoid placing CIFS credentials in the Dockerfile or image layers.
3. Avoid exposing literal credentials in ordinary environment variables or
   command-line arguments. File-backed `--mount` input is permitted.
4. Keep the media mount read-only unless a later requirement explicitly needs
   writes.
5. Preserve the existing Apache application and entrypoint behavior.

## 2. Implementation Instructions

Before making changes, read and follow all instructions in
[`AGENTS.md`](../AGENTS.md). Treat all applicable checklist requirements as
part of this specification.

Do not implement this specification in the current review step. It defines
the proposed Docker change for review.

## 3. Git Project Scope

This specification authorizes future changes only in the `nmeaSearch` Git
project.

It may update:

1. `Dockerfile`.
2. `docker-entrypoint.sh`.
3. Apache static-file configuration if required.
4. README/container examples.
5. A Docker Compose or deployment example, if the project adopts one.

It does not authorize changes to QNAP configuration, gpsVideoExtraction,
gps-api, or unrelated services.

## 4. Current Behavior

The current image:

1. Is based on `httpd:2.4-alpine`.
2. Installs only `gettext`.
3. Copies the static application into Apache's document root.
4. Runs `docker-entrypoint.sh`.
5. Validates and substitutes `PGAPI` and `NOMINATIM`.
6. Starts Apache.
7. Has no mounted CIFS share.
8. Does not expose host or network media to browser clients.

A Dockerfile can define the destination directory and runtime requirements,
but a `RUN mount` in the Dockerfile does not create a persistent runtime
mount. Build-time mounts are not part of the final container filesystem.

## 5. Security and Mounting Decision

### Preferred: host-managed CIFS mount

Mount the CIFS share on the Docker host at:

```text
/mnt/wsl/media
```

Then bind-mount that host path read-only into the same container path.

This is preferred because:

1. The container does not receive `CAP_SYS_ADMIN`.
2. In the preferred mode, the container does not receive CIFS credentials.
3. The image remains credential-free.
4. QNAP credentials are managed by host OS secret/credential facilities.
5. Container restarts preserve the host mount.
6. The image creates an empty, root-owned file at
   `/etc/samba/nmea-media.credentials` with mode `0600`. For the
   container-managed mode, actual credentials are supplied through a
   file-backed command-line mount when the container is created. On first
   startup, the entrypoint persists those values into the empty file. Later
   `docker stop`/`docker start` operations reuse the file without requiring
   the credential input again.
7. The Apache process only receives read-only file access.

### Less-preferred: container-managed CIFS mount

The container can mount CIFS in its entrypoint only when granted additional
Linux capability, typically `CAP_SYS_ADMIN`, and supplied with cifs-utils.
This is less secure because mounting inside a web-serving container increases
its privilege and attack surface.

Use the container-managed option only when the deployment platform cannot
mount CIFS on the host.

## 6. Recommended Design

### Host-side credential file

Create a root-owned credentials file outside the Git project:

```text
/etc/samba/nmea-media.credentials
```

Permissions:

```text
root:root
mode 0600
```

Content:

```text
username=REPLACE_ME
password=REPLACE_ME
domain=OPTIONAL_DOMAIN
```

Never:

1. Commit the credentials file.
2. Copy it into the image.
3. Store the username/password in Docker build arguments.
4. Store the password in a normal environment variable.
5. Expose it in `docker inspect`.

### Host-side persistent mount

Use the host's systemd or `/etc/fstab` mechanism with the credential file.

Conceptual `/etc/fstab` entry:

```fstab
//qnap1/Multimedia /mnt/wsl/media cifs credentials=/etc/samba/nmea-media.credentials,ro,nosuid,nodev,noexec,vers=3.0,iocharset=utf8,_netdev 0 0
```

Deployment details:

1. `vers=3.0` is an initial value only; verify the SMB version accepted by
   the QNAP.
2. Add `uid`/`gid` mappings only if Apache cannot read the mounted content.
3. Keep `ro` required for this feature.
4. Prefer systemd automount/network-online ordering if the QNAP is not
   available at boot.
5. Ensure `/mnt/wsl/media` is mounted before the nmeaSearch container starts.

### Container bind mount

Run nmeaSearch with:

```bash
docker run -d \
  --name nmea-search \
  -e PGAPI=http://192.168.0.115:3000 \
  -e NOMINATIM=http://192.168.0.115:8080 \
  -p 8880:80 \
  --mount type=bind,source=/mnt/wsl/media,target=/mnt/wsl/media,readonly \
  nmea-search:<version>
```

The container never receives the CIFS credentials.

## 7. Dockerfile Changes

Under the preferred host-managed design, the Dockerfile requires:

1. Create the destination directory:

```dockerfile
RUN mkdir -p /mnt/wsl/media
```

2. Keep the existing application and entrypoint.
3. Do not install `cifs-utils`.
4. Do not add `--privileged`.
5. Do not add `CAP_SYS_ADMIN`.
6. Create `/etc/samba/nmea-media.credentials` as an empty root-owned file.
7. Set `/etc/samba/nmea-media.credentials` to mode `0600`.
8. Do not copy a populated `nmea-media.credentials` file into the image.

The image may declare:

```dockerfile
VOLUME ["/mnt/wsl/media"]
```

However, a declared volume is documentation/default behavior only. The actual
deployment must provide the bind mount; a `VOLUME` declaration alone does not
mount the QNAP share.

Apache must expose only the required media subtree. A future implementation
must choose and document an internal URL mapping, for example:

```text
/media/ -> /mnt/wsl/media/
```

With that mapping, the file:

```text
/mnt/wsl/media/Travel-Videos-Frames/2024/Summer2024/2024-06-15-Nubble-Airport-Wilton/2024_0615_140215_391A/frame_00005160.jpg
```

would be available through Apache as:

```text
http://<nmea-search-host>:8880/media/Travel-Videos-Frames/2024/Summer2024/2024-06-15-Nubble-Airport-Wilton/2024_0615_140215_391A/frame_00005160.jpg
```

For a local container using port `8880`, the concrete URL would be:

```text
http://localhost:8880/media/Travel-Videos-Frames/2024/Summer2024/2024-06-15-Nubble-Airport-Wilton/2024_0615_140215_391A/frame_00005160.jpg
```

The `/media/` URL prefix is intentional. It maps to the mounted root without
exposing `/mnt/wsl/media` as a literal browser URL path, and the browser no
longer attempts a prohibited `file:///` load.

<strong style="color: red;">Implementation requirement: Apache maps `/media/`
to `/mnt/wsl/media/`.</strong>

The exact Apache mapping must ensure:

1. JPGs can be loaded using HTTP(S), not `file:///`.
2. Directory listing is disabled.
3. Sensitive non-image files are not unintentionally exposed.
4. Existing SPA/static application paths remain unchanged.

## 8. Entrypoint and Runtime Behavior

For the preferred design, the entrypoint must:

1. Validate that `/mnt/wsl/media` exists.
2. Verify it is a mount, not an accidental ordinary directory in the image.
3. Verify the mount is readable.
4. Fail startup with an actionable message when the required media mount is
   absent or inaccessible.
5. Continue the existing PGAPI and Nominatim substitution.
6. Start Apache only after all required validation succeeds.

The validation must not log usernames, passwords, or credential-file paths
that expose secret material.

Runtime health verification should include:

1. A known file served successfully through the chosen HTTP media URL.
2. A missing file returning the expected HTTP 404.
3. A directory URL not returning a listing.

## 9. Credential Handling

### Most secure choice

For a host-mounted QNAP share:

1. Store credentials in a host-owned root-only file.
2. Keep the file outside the repository and image.
3. Let the host OS mount service read it.
4. Bind-mount only the resulting media filesystem read-only into Docker.

The image defines where credentials are stored, but no CIFS password is
obtained from an image layer.

### Image-created persistent credential file

This option applies to the container-managed CIFS fallback in section 11. It
does not change the preferred host-managed design, in which the container
receives no credentials. The image creates the empty target file and defines
its path, but it does not contain the actual username or password.

If the Docker instance must retain credentials across `docker stop` and
`docker start`, define:

```text
CIFS_CREDENTIALS_FILE=/etc/samba/nmea-media.credentials
```

On first startup:

1. Read actual values from a host credential file supplied with
   `--mount type=bind,...,readonly` at container creation.
2. Copy the values into `/etc/samba/nmea-media.credentials`.
3. Verify the persisted file is root-owned and mode `0600`.
4. Mount the CIFS share.
5. On later starts of the same container, reuse the persisted file.
6. If the source secret mount is no longer attached, do not overwrite the
   persisted file.

Illustrative first startup:

```bash
docker run -d \
  --name nmea-search \
  --cap-add SYS_ADMIN \
  --mount type=bind,source=/secure/nmea-media.credentials,target=/run/secrets/nmea-media.credentials,readonly \
  -p 8880:80 \
  nmea-search:<version>
```

The host source path is referenced by the container command, but the username
and password are not included as literal command-line arguments.

Persistence is in the Docker container writable layer. It survives
`docker stop` and `docker start`, but not `docker rm` followed by container
recreation. Recreated containers require the one-time credential input again
or a separately attached credential volume.

Never expose `/etc/samba/nmea-media.credentials` through Apache, logs,
environment variables, labels, or inspection output.

### Secret rotation

To rotate credentials:

1. Update the host credential file.
2. Remount the CIFS share or restart the host mount unit.
3. Restart nmeaSearch if required for availability.

Do not require an image rebuild for password rotation.

### If orchestration secrets are mandatory

If the fallback container-managed design is adopted:

1. Use Docker Swarm secrets or an equivalent file-mounted secret manager.
2. Mount the secret file read-only at `/run/secrets/...`.
3. Construct a temporary CIFS credential file only if the mount utility
   requires it.
4. Never pass the password as a literal command-line argument, environment
   variable, or image-layer value. A read-only secret-file bind mount is
   acceptable command-line input.
5. Remove temporary secret copies after mount succeeds.
6. Never log secret-file contents.

Docker Compose `secrets:` from a host file is preferable to credentials in
`environment:`. Plain Compose secrets are still file-backed, but the host
must protect the source file with restrictive permissions.

## 10. Container Run and Restart

With a host-managed CIFS mount, the same run configuration can stop and start
or recreate the container without re-entering credentials:

```bash
docker stop nmea-search
docker start nmea-search
```

Or recreate it with the documented `--mount` command.

The host mount must remain active. If it disappears:

1. Docker may expose an empty or stale bind-mount target.
2. The entrypoint must fail or Apache must not claim media is available.
3. Operations must restore the host mount before restarting the container.

Do not copy credentials into the container restart metadata.

## 11. Alternative Container-Managed CIFS Mount

Use only when the host-managed design is impossible.

Required image/deployment changes:

1. Install `cifs-utils`.
2. Create `/mnt/wsl/media`.
3. Run the entrypoint as root long enough to perform the mount.
4. Read CIFS username/password from file-backed secrets.
5. Mount with `-o ro,nosuid,nodev,noexec`.
6. Drop privileges before starting Apache if the base image and process
   model permit it.
7. Grant the container only the required Linux capability; `--privileged` is
   not acceptable.

Illustrative runtime parameters:

```bash
--cap-add SYS_ADMIN
--mount type=bind,source=/run/credentials/cifs,target=/run/secrets/cifs,readonly
```

The exact capability and AppArmor/SELinux profile must be documented and
tested on the target host. Mounting CIFS inside a container commonly requires
host/kernel and container-runtime support beyond a normal Dockerfile change.

Container-managed credentials survive a restart only if the same secret files
are attached again by the orchestrator. They are not stored in the container
or image.

## 12. Testing

### Automated/static

1. Verify the Dockerfile contains no CIFS username/password values.
2. Verify no credential-like build arguments exist and no populated
   credential file is copied into the image.
3. Verify the final entrypoint source has no secret logging.
4. Verify `/mnt/wsl/media` is created.
5. Verify deployment examples use read-only bind mounts.

### Runtime

1. Mount a test CIFS share on the host.
2. Start nmeaSearch with the read-only bind mount.
3. Confirm a known JPG loads through HTTP in a new browser tab.
4. Confirm container write attempts fail with read-only errors.
5. Stop and start the container.
6. Confirm the media remains available without re-entering credentials.
7. Stop the host mount and confirm entrypoint/startup fails clearly rather
   than silently serving an empty directory.
8. Rotate the test credential and remount.

### Security

1. Inspect the image for secrets.
2. Inspect container environment and labels for secrets.
3. Confirm Apache cannot write to the share.
4. Confirm no directory listing exposes unrelated media.

## 13. Compatibility and Documentation

Update README Docker examples with:

1. Host CIFS mount prerequisite.
2. Root-only credential-file requirement.
3. The read-only bind-mount flag.
4. Stop/start and recreation behavior.
5. Credential rotation process.
6. Failure behavior when the host mount is absent.
7. The media HTTP URL convention used by nmeaSearch.

Existing PGAPI, Nominatim, port mapping, Apache startup, and application
configuration behavior must remain unchanged.

## 14. Completion Criteria

1. The Docker image contains no CIFS credentials.
2. `//qnap1/Multimedia` is available at `/mnt/wsl/media` using a persistent
   host mount.
3. The container receives `/mnt/wsl/media` read-only.
4. Container stop/start does not require re-entering credentials for the same
   container instance; the image itself contains only an empty `0600` file.
5. nmeaSearch can serve required JPGs through HTTP.
6. Directory listing and write access are unavailable.
7. Missing mount conditions fail visibly.
8. Existing application startup and routes remain compatible.
9. Documentation contains no real credentials.
10. The implementation is validated with `git diff --check`, which must pass.

## 15. Explicit Exclusions

1. Mounting CIFS during `docker build`.
2. Embedding CIFS credentials in `Dockerfile`, image labels, environment
   variables, or Git.
3. Storing a populated `nmea-media.credentials` within the Git project or
   copying it into an image at build time.
4. Running the web container as `--privileged`.
5. Container write access to the media share.
6. Exposing the entire QNAP share through Apache directory listing.
7. Automatic QNAP user provisioning.
8. Implementing browser `file:///` access.
