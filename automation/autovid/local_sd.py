"""Free last-resort image generator: SD-Turbo running on the machine's own CPU (no service, no key, no cost).

Used by free.py when the online providers fail. The model (stabilityai/sd-turbo, about 2.5 GB) downloads once from
Hugging Face into HF_HOME (the workflow caches it). One 512x896 image takes roughly 10-30 s on a GitHub runner.
torch + diffusers are imported lazily, so nothing here is needed unless the provider is actually used.
"""
import io, os

MODEL = os.environ.get('AUTOVID_LOCAL_MODEL', 'stabilityai/sd-turbo')
STEPS = int(os.environ.get('AUTOVID_LOCAL_STEPS', '2'))
W, H = 512, 896          # 9:16-ish, multiples of 64; upscaled to 1080x1920 afterwards

_pipe = None


def available():
    try:
        import torch, diffusers  # noqa: F401
        return True
    except Exception:
        return False


def _load():
    global _pipe
    if _pipe is None:
        import torch
        from diffusers import AutoPipelineForText2Image
        torch.set_num_threads(max(1, os.cpu_count() or 1))
        _pipe = AutoPipelineForText2Image.from_pretrained(MODEL, torch_dtype=torch.float32)
        _pipe.set_progress_bar_config(disable=True)
    return _pipe


def generate(prompt, seed):
    """PNG bytes for one image. SD-Turbo reads at most 77 tokens, so the style words go first."""
    import torch
    pipe = _load()
    text = ('pixar style 3d animated film still, disney, octane render, soft lighting, ' + prompt)[:600]
    g = torch.Generator('cpu').manual_seed(int(seed) % (2 ** 31))
    img = pipe(prompt=text, num_inference_steps=STEPS, guidance_scale=0.0, width=W, height=H, generator=g).images[0]
    buf = io.BytesIO()
    img.save(buf, format='PNG')
    return buf.getvalue()
