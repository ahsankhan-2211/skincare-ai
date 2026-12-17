"""
PyTorch CNN Architecture (MobileNetV2 / EfficientNet-B0) & Grad-CAM Hook Utility.

Requires optional PyTorch & torchvision installation for deep-learning training.
"""

from __future__ import annotations

try:
    import torch
    import torch.nn as nn
    from torchvision import models
except ImportError:
    torch = None
    nn = None
    models = None


def build_skin_pattern_cnn(
    architecture: str = "mobilenet_v2", num_classes: int = 4, pretrained: bool = True
):
    """Instantiate a transfer-learning CNN backbone for research visual-pattern classification."""
    if torch is None or models is None:
        raise ImportError("PyTorch and torchvision are required for CNN training.")

    if architecture == "mobilenet_v2":
        weights = models.MobileNet_V2_Weights.DEFAULT if pretrained else None
        net = models.mobilenet_v2(weights=weights)
        in_features = net.classifier[1].in_features
        net.classifier[1] = nn.Linear(in_features, num_classes)
        target_layer = net.features[-1]
        return net, target_layer

    if architecture == "efficientnet_b0":
        weights = models.EfficientNet_B0_Weights.DEFAULT if pretrained else None
        net = models.efficientnet_b0(weights=weights)
        in_features = net.classifier[1].in_features
        net.classifier[1] = nn.Linear(in_features, num_classes)
        target_layer = net.features[-1]
        return net, target_layer

    raise ValueError(f"Unsupported architecture: {architecture}")


class PyTorchGradCAM:
    """Standard Grad-CAM activation extractor for PyTorch CNN convolutional feature maps."""

    def __init__(self, model, target_layer):
        self.model = model
        self.activations = None
        self.gradients = None
        target_layer.register_forward_hook(self._save_activation)
        target_layer.register_full_backward_hook(self._save_gradient)

    def _save_activation(self, _module, _inp, out):
        self.activations = out.detach()

    def _save_gradient(self, _module, _grad_in, grad_out):
        self.gradients = grad_out[0].detach()

    def compute(self, input_tensor, class_idx: int | None = None):
        self.model.eval()
        logits = self.model(input_tensor)
        if class_idx is None:
            class_idx = int(logits.argmax(dim=1).item())
        self.model.zero_grad()
        logits[0, class_idx].backward()

        weights = self.gradients.mean(dim=(2, 3), keepdim=True)
        cam = torch.relu((weights * self.activations).sum(dim=1, keepdim=True))
        cam = cam.squeeze().cpu().numpy()
        cam = (cam - cam.min()) / (cam.max() - cam.min() + 1e-8)
        return cam, logits.softmax(dim=1).detach().cpu().numpy()[0]
