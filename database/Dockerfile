FROM postgres:15-alpine
ENV POSTGRES_USER=postgres
ENV POSTGRES_PASSWORD=1193572@
ENV POSTGRES_DB=click
COPY backup_click.sql /docker-entrypoint-initdb.d/backup_click.sql
