FROM python:3.15-slim

# Run as a non-root, arbitrary UID (OpenShift/Kyverno-friendly)
RUN useradd --uid 10001 --create-home api
WORKDIR /app

COPY pyproject.toml ./
COPY src ./src
RUN pip install --no-cache-dir .

USER 10001
EXPOSE 8080
CMD ["uvicorn", "cyhy_enrollment_api.main:app", "--host", "0.0.0.0", "--port", "8080"]
