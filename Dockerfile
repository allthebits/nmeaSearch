FROM httpd:2.4-alpine

RUN apk add --no-cache gettext

COPY nmeaSearch.html /usr/local/apache2/htdocs/nmeaSearch.html
COPY nmeaSearch.html /usr/local/apache2/htdocs/index.html
COPY nmeaSearch.css nmeaSearch.js /usr/local/apache2/htdocs/
COPY js/ /usr/local/apache2/htdocs/js/
COPY docker-entrypoint.sh /usr/local/bin/docker-entrypoint.sh

RUN chmod +x /usr/local/bin/docker-entrypoint.sh

EXPOSE 80

ENTRYPOINT ["/usr/local/bin/docker-entrypoint.sh"]
