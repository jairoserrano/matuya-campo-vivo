FROM eclipse-temurin:21-jdk-jammy AS java
WORKDIR /app
COPY campo/install.sh campo/jdk.sh campo/
RUN bash campo/install.sh
COPY campo/Live.java campo/Paths.java campo/Rescue.java campo/Ebdi.java campo/
RUN mkdir campo/build && javac --release 21 -encoding UTF-8 -cp '.deps/bin/besa.jar:.deps/lib/*' -d campo/build campo/Live.java campo/Paths.java campo/Rescue.java campo/Ebdi.java && \
    jlink --add-modules java.se,jdk.unsupported,jdk.crypto.ec --strip-debug --no-header-files --no-man-pages --output /opt/jre

FROM python:3.12-slim-bookworm
WORKDIR /app
RUN pip install --no-cache-dir Flask==3.1.3 waitress==3.0.2 pyarrow==19.0.1 duckdb==2.0.1 && mkdir /data && chown 10001:10001 /data
COPY --from=java /opt/jre /opt/jre
COPY --from=java /app/.deps/bin .deps/bin/
COPY --from=java /app/.deps/lib .deps/lib/
COPY --from=java /app/campo/build campo/build/
COPY campo/*.py campo/besa.sh campo/jdk.sh campo/confbesa.xml campo/crops.json campo/cultivos.json campo/series.json campo/ecv.json campo/
COPY web/ web/
COPY deploy.py .
ENV PATH="/opt/jre/bin:${PATH}" CAMPO_PRECOMPILED=1 CAMPO_STATE=/data/world.json PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
USER 10001:10001
EXPOSE 8080
HEALTHCHECK --interval=20s --timeout=10s --start-period=20s --retries=3 CMD python -c "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8080/healthz', timeout=8).close()"
CMD ["python","deploy.py"]
