import unittest
from io import BytesIO
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch

from fastapi import HTTPException
from fastapi.testclient import TestClient
from PIL import Image

from backend.app.main import (
    _prepare_model_image,
    _run_local_inference,
    _select_device,
    _validate_image,
    _validate_model_path,
    app,
)


class BackendValidationTests(unittest.TestCase):
    def test_valid_png_is_accepted(self):
        image_bytes = BytesIO()
        Image.new("RGB", (4, 4), "white").save(image_bytes, format="PNG")

        _validate_image(image_bytes.getvalue())

    def test_unsupported_image_data_is_rejected(self):
        with self.assertRaises(HTTPException) as error:
            _validate_image(b"not an image")

        self.assertEqual(error.exception.status_code, 415)

    @patch("rembg.new_session")
    @patch("rembg.remove")
    def test_preprocessing_uses_lightweight_background_model(
        self, mock_remove, mock_new_session
    ):
        session = object()
        mock_new_session.return_value = session
        foreground = Image.new("RGBA", (40, 40), (0, 0, 0, 0))
        for x in range(10, 30):
            for y in range(10, 30):
                foreground.putpixel((x, y), (200, 30, 40, 255))
        mock_remove.return_value = foreground

        source = BytesIO()
        Image.new("RGB", (40, 40), "white").save(source, format="PNG")

        with TemporaryDirectory() as directory:
            output_path = Path(directory) / "prepared.png"
            _prepare_model_image(source.getvalue(), output_path)
            with Image.open(output_path) as prepared:
                self.assertEqual(prepared.mode, "RGB")
                self.assertEqual(prepared.size, (24, 24))
                self.assertEqual(prepared.getpixel((12, 12)), (200, 30, 40))
                self.assertEqual(prepared.getpixel((0, 0)), (127, 127, 127))

        mock_new_session.assert_called_once_with("u2netp")
        mock_remove.assert_called_once()
        self.assertIs(mock_remove.call_args.kwargs["session"], session)

    def test_local_inference_creates_scene_directory_for_no_remove_bg(self):
        with TemporaryDirectory() as directory:
            output_dir = Path(directory) / "models"

            def fake_run(command, **_kwargs):
                output_path = Path(command[command.index("--output-dir") + 1])
                self.assertTrue((output_path / "0").is_dir())
                self.assertIn("--no-remove-bg", command)
                (output_path / "0" / "mesh.glb").write_bytes(b"glTFsample")

            with (
                patch("backend.app.main.OUTPUT_DIR", output_dir),
                patch("backend.app.main.TRIPOSR_DIR", Path(directory)),
                patch("backend.app.main._local_model_ready", return_value=True),
                patch("backend.app.main._prepare_model_image"),
                patch("backend.app.main._select_device", return_value="cpu"),
                patch("backend.app.main.subprocess.run", side_effect=fake_run),
            ):
                model_data = _run_local_inference(b"image")

        self.assertEqual(model_data, b"glTFsample")

    def test_cloud_model_url_must_be_a_local_result_path(self):
        with self.assertRaises(ValueError):
            _validate_model_path("https://attacker.example/model.glb")

    def test_cloud_model_url_accepts_result_route(self):
        self.assertEqual(
            _validate_model_path("/api/result/0123456789abcdef0123456789abcdef.glb"),
            "/api/result/0123456789abcdef0123456789abcdef.glb",
        )

    @patch("backend.app.main._cloud_url", return_value="")
    @patch("backend.app.main._local_model_ready", return_value=False)
    def test_health_reports_missing_model_as_not_ready(
        self, _mock_local_ready, _mock_cloud_url
    ):
        response = TestClient(app).get("/api/health")

        self.assertEqual(response.status_code, 200)
        self.assertFalse(response.json()["ready"])
        self.assertTrue(response.json()["inference_implemented"])

    @patch.dict("os.environ", {"IMAGETO3D_DEVICE": "auto"})
    @patch("backend.app.main._gpu_memory_mib", return_value=4096)
    def test_auto_device_uses_cpu_below_six_gib(self, _mock_gpu_memory):
        self.assertEqual(_select_device(), "cpu")


if __name__ == "__main__":
    unittest.main()
