import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, test, vi } from "vitest";
import ChatComposer from "../features/chat/ui/component/ChatComposer";

function renderComposer(overrides = {}) {
  const props = {
    message: "",
    onMessageChange: vi.fn(),
    onSubmit: vi.fn((e) => e.preventDefault()),
    onStopGeneration: vi.fn(),
    onPaste: vi.fn(),
    onFileChange: vi.fn(),
    onImageChange: vi.fn(),
    onRemoveImage: vi.fn(),
    onRemoveDocument: vi.fn(),
    attachedImages: [],
    attachedDocuments: [],
    webSearchMode: false,
    onToggleWebSearch: vi.fn(),
    onDisableWebSearch: vi.fn(),
    imageGenMode: false,
    onToggleImageGen: vi.fn(),
    onDisableImageGen: vi.fn(),
    pdfGenMode: false,
    onTogglePdfGen: vi.fn(),
    onDisablePdfGen: vi.fn(),
    sendStatus: "idle",
    uploadStatus: "idle",
    uploadingFileName: "",
    ...overrides,
  };
  return { ...render(<ChatComposer {...props} />), props };
}

describe("ChatComposer", () => {
  test("opens + submenu and toggles web search mode", () => {
    const { props } = renderComposer();

    const plusBtn = screen.getByRole("button", {
      name: "Open attachment and tool menu",
    });
    fireEvent.click(plusBtn);

    expect(screen.getByRole("menuitem", { name: /Add files/i })).toBeInTheDocument();
    expect(screen.getByRole("menuitem", { name: /Add images/i })).toBeInTheDocument();

    const webToggle = screen.getByRole("menuitemcheckbox", {
      name: /Web search/i,
    });
    fireEvent.click(webToggle);
    expect(props.onToggleWebSearch).toHaveBeenCalledTimes(1);
  });

  test("submits on Enter without Shift, and skips submit on Shift+Enter", () => {
    const { props } = renderComposer({ message: "Hello Cove" });
    const textarea = screen.getByPlaceholderText("Ask anything");

    fireEvent.keyDown(textarea, { key: "Enter", shiftKey: true });
    expect(props.onSubmit).not.toHaveBeenCalled();

    fireEvent.keyDown(textarea, { key: "Enter", shiftKey: false });
    expect(props.onSubmit).toHaveBeenCalledTimes(1);
  });

  test("shows Stop button while streaming and triggers stop handler", () => {
    const { props } = renderComposer({ sendStatus: "loading" });

    const stopBtn = screen.getByRole("button", { name: "Stop generating" });
    fireEvent.click(stopBtn);
    expect(props.onStopGeneration).toHaveBeenCalledTimes(1);
  });

  test("renders web search chip and attachment chips with remove callbacks", () => {
    const { props } = renderComposer({
      webSearchMode: true,
      attachedImages: [
        { dataUrl: "data:image/png;base64,AAA=", name: "shot.png" },
      ],
      attachedDocuments: [
        { id: "doc-1", fileName: "spec.pdf", pageCount: 3, chunkCount: 5 },
      ],
    });

    expect(screen.getByPlaceholderText("Search the web...")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Disable web search" }));
    expect(props.onDisableWebSearch).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole("button", { name: "Remove shot.png" }));
    expect(props.onRemoveImage).toHaveBeenCalledWith(0);

    fireEvent.click(screen.getByRole("button", { name: "Remove spec.pdf" }));
    expect(props.onRemoveDocument).toHaveBeenCalledWith("doc-1");
  });

  test("toggles Create image and Create PDF from + menu and renders mode chips", () => {
    const { props } = renderComposer();

    fireEvent.click(
      screen.getByRole("button", { name: "Open attachment and tool menu" }),
    );

    const imageToggle = screen.getByRole("menuitemcheckbox", {
      name: /Create image/i,
    });
    fireEvent.click(imageToggle);
    expect(props.onToggleImageGen).toHaveBeenCalledTimes(1);

    fireEvent.click(
      screen.getByRole("button", { name: "Open attachment and tool menu" }),
    );
    const pdfToggle = screen.getByRole("menuitemcheckbox", {
      name: /Create PDF/i,
    });
    fireEvent.click(pdfToggle);
    expect(props.onTogglePdfGen).toHaveBeenCalledTimes(1);
  });

  test("renders Edit image chip when imageGenMode is active with attached images", () => {
    const { props } = renderComposer({
      imageGenMode: true,
      attachedImages: [
        { dataUrl: "data:image/png;base64,AAA=", name: "base.png" },
      ],
    });

    expect(screen.getByText("Edit image")).toBeInTheDocument();
    expect(
      screen.getByPlaceholderText("Describe how to edit the attached image(s)..."),
    ).toBeInTheDocument();
    fireEvent.click(
      screen.getByRole("button", { name: "Disable image generation" }),
    );
    expect(props.onDisableImageGen).toHaveBeenCalledTimes(1);
  });

  test("renders Create PDF chip and allows submitting empty prompt in PDF mode", () => {
    const { props } = renderComposer({ pdfGenMode: true });

    expect(screen.getByText("Create PDF")).toBeInTheDocument();
    const sendBtn = screen.getByRole("button", { name: "Send message" });
    expect(sendBtn).not.toBeDisabled();

    fireEvent.click(
      screen.getByRole("button", { name: "Disable PDF generation" }),
    );
    expect(props.onDisablePdfGen).toHaveBeenCalledTimes(1);
  });
});
