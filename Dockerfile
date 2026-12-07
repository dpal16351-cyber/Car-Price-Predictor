FROM python:3.12-slim
WORKDIR /app
COPY requirements.txt constraints-linux-py312.txt ./
RUN python -m pip install --no-cache-dir -r requirements.txt -c constraints-linux-py312.txt
COPY train.py quicker_car.csv ./
RUN python train.py
COPY main.py .
COPY static/ ./static/
EXPOSE 8000
CMD ["/bin/sh", "-c", "exec python -m uvicorn main:app --host 0.0.0.0 --port \"${PORT:-8000}\""]
