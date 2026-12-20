"""pytest configuration for the container smoke tests.

The container pipeline runs this suite once per image flavor, passing
the image it just built and pushed as --image-tag (a digest reference).
Tests dispatch on the flavor derived from the image name.
"""

# Third-Party Libraries
import pytest


def pytest_addoption(parser):
    """Register the image reference under test."""
    parser.addoption(
        "--image-tag",
        required=True,
        help="image reference to test (as pushed by the build stage)",
    )


@pytest.fixture(scope="session")
def image_tag(request):
    """Return the image reference under test."""
    return request.config.getoption("--image-tag")


@pytest.fixture(scope="session")
def flavor(image_tag):
    """Return which of the images is under test, from its name."""
    for name in ("api", "db", "frontend"):
        if f"/{name}@" in image_tag or f"/{name}:" in image_tag:
            return name
    pytest.fail(f"cannot determine image flavor from {image_tag}")
