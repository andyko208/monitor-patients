import "@testing-library/jest-dom/vitest";

// jsdom lacks the Web Audio + dialog APIs the app touches. These no-op stubs let
// component tests mount without exercising real audio; audio behavior itself is
// covered by the pure-module unit tests (lib/audio/*), not jsdom.
if (typeof HTMLDialogElement !== "undefined") {
  if (!HTMLDialogElement.prototype.showModal) {
    HTMLDialogElement.prototype.showModal = function showModal(this: HTMLDialogElement) {
      this.setAttribute("open", "");
    };
  }
  if (!HTMLDialogElement.prototype.close) {
    HTMLDialogElement.prototype.close = function close(this: HTMLDialogElement) {
      this.removeAttribute("open");
    };
  }
}
