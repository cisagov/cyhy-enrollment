"""Smoke tests: each image must start and serve its role.

api      -- serves /healthz against a throwaway Postgres sidecar.
frontend -- serves the SPA shell.
db       -- initdb applies the migrations (the docker-compose path) and
            apply-migrations brings an empty database to schema (the
            Kubernetes path), idempotently.
"""

# Standard Python Libraries
import time
import uuid

# Third-Party Libraries
import docker
import pytest
import requests

POSTGRES_SIDECAR = "postgres:17-alpine"
STARTUP_TIMEOUT = 90

client = docker.from_env()


def _host_port(container, port="8080/tcp"):
    """Wait for and return the host port mapped to a container port."""
    deadline = time.time() + STARTUP_TIMEOUT
    while time.time() < deadline:
        container.reload()
        mapping = container.attrs["NetworkSettings"]["Ports"].get(port)
        if mapping:
            return mapping[0]["HostPort"]
        time.sleep(1)
    pytest.fail(f"no host port mapped for {port}")


def _get_until_ok(url):
    """Poll a URL until it returns 200; return the response."""
    deadline = time.time() + STARTUP_TIMEOUT
    last = None
    while time.time() < deadline:
        try:
            resp = requests.get(url, timeout=5)
            if resp.status_code == 200:
                return resp
            last = f"HTTP {resp.status_code}"
        except requests.RequestException as exc:
            last = repr(exc)
        time.sleep(1)
    pytest.fail(f"{url} never returned 200: {last}")


@pytest.fixture(scope="session")
def api_container(image_tag, flavor):
    """Run the api image with a Postgres sidecar on a private network."""
    if flavor != "api":
        pytest.skip("api image only")
    suffix = uuid.uuid4().hex[:8]
    network = client.networks.create(f"cyhy-test-{suffix}")
    db = client.containers.run(
        POSTGRES_SIDECAR,
        detach=True,
        environment={"POSTGRES_PASSWORD": "x"},
        name=f"cyhy-test-db-{suffix}",
        network=network.name,
    )
    api = client.containers.run(
        image_tag,
        detach=True,
        environment={
            "DATABASE_URL": (
                f"postgresql://postgres:x@cyhy-test-db-{suffix}:5432/postgres"
            )
        },
        name=f"cyhy-test-api-{suffix}",
        network=network.name,
        ports={"8080/tcp": None},
    )
    yield api
    for container in (api, db):
        container.remove(force=True)
    network.remove()


def test_api_healthz(api_container):
    """The api must answer /healthz once its database is reachable."""
    port = _host_port(api_container)
    resp = _get_until_ok(f"http://localhost:{port}/healthz")
    assert resp.json() == {"status": "ok"}


@pytest.fixture(scope="session")
def frontend_container(image_tag, flavor):
    """Run the frontend image.

    nginx resolves proxy_pass upstreams at startup, so the API_UPSTREAM
    host must resolve for the container to boot. The override also
    proves the envsubst mechanism is live: the upstream points at a
    loopback port nothing listens on (8080 would loop back to nginx
    itself).
    """
    if flavor != "frontend":
        pytest.skip("frontend image only")
    container = client.containers.run(
        image_tag,
        detach=True,
        environment={"API_UPSTREAM": "api:9"},
        extra_hosts={"api": "127.0.0.1"},
        name=f"cyhy-test-frontend-{uuid.uuid4().hex[:8]}",
        ports={"8080/tcp": None},
    )
    yield container
    container.remove(force=True)


def test_frontend_serves_spa(frontend_container):
    """The frontend must serve the SPA shell, including for deep links."""
    port = _host_port(frontend_container)
    resp = _get_until_ok(f"http://localhost:{port}/")
    assert '<div id="app">' in resp.text
    # Vue Router history mode: unknown paths fall back to the shell.
    deep = requests.get(f"http://localhost:{port}/some/deep/link", timeout=5)
    assert deep.status_code == 200
    assert '<div id="app">' in deep.text


def test_frontend_runtime_env_and_robots(frontend_container):
    """Serve-time flag and robots header must render from nginx env.

    The image defaults are the fail-safe posture: environment
    development, indexing refused.
    """
    port = _host_port(frontend_container)
    resp = _get_until_ok(f"http://localhost:{port}/runtime-env.js")
    assert '"environment":"development"' in resp.text
    root = requests.get(f"http://localhost:{port}/", timeout=5)
    assert root.headers.get("X-Robots-Tag") == "noindex, nofollow"


def test_frontend_proxies_api(frontend_container):
    """/api/* must hit the proxy block, not the SPA fallback.

    With no live upstream a 502 is the proof: a 200 would mean the
    request fell through to the SPA shell instead of being proxied.
    """
    port = _host_port(frontend_container)
    resp = requests.get(f"http://localhost:{port}/api/healthz", timeout=5)
    assert resp.status_code == 502


@pytest.fixture(scope="session")
def db_container(image_tag, flavor):
    """Run the db image as Postgres and wait for the final server.

    Readiness is polled over TCP: the throwaway server initdb runs
    during first boot only listens on the socket, so a TCP connection
    proves the real server (with migrations applied) is up.
    """
    if flavor != "db":
        pytest.skip("db image only")
    container = client.containers.run(
        image_tag,
        detach=True,
        environment={"POSTGRES_PASSWORD": "x"},
        name=f"cyhy-test-migrations-{uuid.uuid4().hex[:8]}",
    )
    deadline = time.time() + STARTUP_TIMEOUT
    while time.time() < deadline:
        exit_code, _ = container.exec_run(
            ["psql", "-h", "127.0.0.1", "-U", "postgres", "-tAc", "SELECT 1"],
            environment={"PGPASSWORD": "x"},
        )
        if exit_code == 0:
            break
        time.sleep(1)
    else:
        pytest.fail("Postgres never became ready over TCP")
    yield container
    container.remove(force=True)


def test_initdb_applied_migrations(db_container):
    """First boot must apply the migrations (docker-compose path)."""
    exit_code, output = db_container.exec_run(
        [
            "psql",
            "-h",
            "127.0.0.1",
            "-U",
            "postgres",
            "-tAc",
            "SELECT count(*) FROM enrollment.service",
        ],
        environment={"PGPASSWORD": "x"},
    )
    assert exit_code == 0, output.decode()
    assert int(output.decode().strip()) > 0


def test_apply_migrations_from_empty(db_container):
    """apply-migrations must migrate an empty database (Kubernetes path)."""
    exit_code, output = db_container.exec_run(
        ["createdb", "-h", "127.0.0.1", "-U", "postgres", "fresh"],
        environment={"PGPASSWORD": "x"},
    )
    assert exit_code == 0, output.decode()

    url = "postgresql://postgres:x@127.0.0.1:5432/fresh"
    exit_code, output = db_container.exec_run(
        ["apply-migrations"], environment={"DATABASE_URL": url}
    )
    text = output.decode()
    assert exit_code == 0, text
    assert "applying 0001_init.sql" in text

    exit_code, output = db_container.exec_run(
        ["psql", url, "-tAc", "SELECT count(*) FROM enrollment.service"]
    )
    assert exit_code == 0, output.decode()
    assert int(output.decode().strip()) > 0

    # Idempotency: a second run applies nothing.
    exit_code, output = db_container.exec_run(
        ["apply-migrations"], environment={"DATABASE_URL": url}
    )
    text = output.decode()
    assert exit_code == 0, text
    assert "applying" not in text
