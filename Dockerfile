FROM node:22-bookworm-slim AS web
WORKDIR /app
COPY sites ./sites
COPY scripts/build.sh ./scripts/
RUN sh scripts/build.sh
FROM python:3.12-slim
WORKDIR /app
COPY backend/requirements.txt ./backend/
RUN pip install --no-cache-dir -r backend/requirements.txt tzdata
COPY backend ./backend
COPY sites/account.js ./sites/account.js
COPY --from=web /app/sites/resolvenet/dist ./sites/resolvenet/dist
COPY --from=web /app/sites/retailer/dist ./sites/retailer/dist
COPY --from=web /app/sites/manufacturer/dist ./sites/manufacturer/dist
COPY sites/service-center-a/public ./sites/service-center-a/public
COPY sites/service-center-b/public ./sites/service-center-b/public
COPY sites/service-center-c/public ./sites/service-center-c/public
COPY sites/logistics/public ./sites/logistics/public
ENV RESOLVE_BIND=0.0.0.0
EXPOSE 3000-3006
CMD ["python","backend/serve.py"]
