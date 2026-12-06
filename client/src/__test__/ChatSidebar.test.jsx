import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, test, vi } from "vitest";
import ChatSidebar from "../features/chat/ui/component/ChatSidebar";

const sampleSessions = [
  {
    id: "s1",
    title: "React Architecture",
    createdAt: "2026-12-01T10:00:00Z",
    isLocal: false,
  },
  {
    id: "s2",
    title: "MongoDB Indexing",
    createdAt: "2026-12-02T10:00:00Z",
    isLocal: false,
  },
];

function renderSidebar(overrides = {}) {
  const props = {
    user: { name: "Abhinay Mhatre", email: "abhinay@example.com" },
    sessions: sampleSessions,
    activeSessionId: "s1",
    listStatus: "succeeded",
    mobileOpen: false,
    desktopOpen: true,
    onCloseMobile: vi.fn(),
    onCloseDesktop: vi.fn(),
    onNewChat: vi.fn(),
    onSelectSession: vi.fn(),
    onRenameSession: vi.fn(),
    onRequestDeleteSession: vi.fn(),
    onOpenProfile: vi.fn(),
    onLogout: vi.fn(),
    ...overrides,
  };
  return { ...render(<ChatSidebar {...props} />), props };
}

describe("ChatSidebar", () => {
  test("filters conversations by search input", () => {
    renderSidebar();

    const searchInput = screen.getByLabelText("Search conversations");
    fireEvent.change(searchInput, { target: { value: "mongo" } });

    expect(screen.getByText("MongoDB Indexing")).toBeInTheDocument();
    expect(screen.queryByText("React Architecture")).not.toBeInTheDocument();
  });

  test("opens triple-dot menu for rename and delete actions", () => {
    const { props } = renderSidebar();

    fireEvent.click(
      screen.getByRole("button", { name: "Options for React Architecture" }),
    );

    fireEvent.click(screen.getByRole("menuitem", { name: "Rename" }));
    const renameInput = screen.getByDisplayValue("React Architecture");
    fireEvent.change(renameInput, { target: { value: "Frontend Refactor" } });
    fireEvent.keyDown(renameInput, { key: "Enter" });
    expect(props.onRenameSession).toHaveBeenCalledWith(
      "s1",
      "Frontend Refactor",
    );

    fireEvent.click(
      screen.getByRole("button", { name: "Options for MongoDB Indexing" }),
    );
    fireEvent.click(screen.getByRole("menuitem", { name: "Delete" }));
    expect(props.onRequestDeleteSession).toHaveBeenCalledWith(
      sampleSessions[1],
    );
  });

  test("displays daily token meter inside user menu when tokenUsage is provided", () => {
    renderSidebar({
      tokenUsage: { used: 3250, limit: 15000, remaining: 11750 },
    });

    fireEvent.click(screen.getByRole("button", { name: /Abhinay Mhatre/i }));
    expect(screen.getByText("Daily tokens")).toBeInTheDocument();
    expect(screen.getByText(/3,250\s*\/\s*15,000/)).toBeInTheDocument();
  });
});
