# The static server: nginx serving one release of a static app with the headers the release
# gives each path. build.sh builds it from a context that holds this folder's files and, for
# mounted-pyodide, Pyodide's folder in pyodide/, or, for baked, the release in release/: its site/
# and its nginx/ files.
#   --target mounted          the release comes from a Cloud Storage volume mounted at /srv, laid
#                             out as README.md says, and RELEASE names it when the container starts
#   --target mounted-pyodide  the same, with pyodide/<h>/ inside the image rather than from the mount
#   --target baked            the release is inside the image, for Kubernetes and other clouds
# NGINX_IMAGE is an nginx image on Alpine, whose packages the build upgrades.
ARG NGINX_IMAGE=nginx:1.30-alpine

FROM ${NGINX_IMAGE} AS mounted
# Alpine's fixes since the nginx image was built, such as brotli-libs'
RUN apk upgrade --no-cache
COPY default.conf /etc/nginx/conf.d/default.conf
COPY 40-mq-release.sh /docker-entrypoint.d/40-mq-release.sh
RUN mkdir -p /etc/nginx/mq /srv
ENV CONTENT=mounted APP=su RELEASE=
EXPOSE 8080

FROM mounted AS mounted-pyodide
COPY pyodide/ /opt/mq/pyodide/

FROM mounted AS baked
ARG APP=su
ARG RELEASE
COPY release/ /srv/releases/${APP}/${RELEASE}/
ENV CONTENT=baked APP=${APP} RELEASE=${RELEASE}
# The release's config, checked at build time rather than when the container starts
RUN /docker-entrypoint.d/40-mq-release.sh && nginx -t
