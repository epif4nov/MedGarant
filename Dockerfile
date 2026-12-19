FROM python:3.12-slim
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY backend backend
COPY evaluation evaluation
COPY data data
COPY frontend/dist frontend/dist
USER 65534
CMD ["python","-m","uvicorn","backend.app.main:app","--host","0.0.0.0","--port","8077","--no-access-log"]
