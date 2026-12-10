import { describe, expect, it } from "vitest";
import { explainRefusal } from "./refusals";

describe("a refused session, explained", () => {
  it("says to quit the EA app when it is running", () => {
    const r = explainRefusal("Close the existing EADesktop process before starting Afterhours.");
    expect(r.title).toBe("Close the EA app first");
    expect(r.text).toMatch(/The EA app is running.*Exit/);
    expect(r.retry).toBe(true);
    expect(r.detail).toBe("Close the existing EADesktop process before starting Afterhours.");
    expect(
      explainRefusal("Close the existing Origin process before starting Afterhours.").title,
    ).toBe("Close Origin first");
  });

  it("tells a running game apart from the EA app", () => {
    const r = explainRefusal("Close the existing NFS16 process before starting Afterhours.");
    expect(r.title).toBe("The game is already running");
    expect(r.text).toMatch(/^Need for Speed is already open/);
  });

  it("explains the launcher port", () => {
    const r = explainRefusal(
      "Local port 3216 is occupied; close the application using it and retry.",
    );
    expect(r.title).toBe("Another program is in the way");
    expect(r.retry).toBe(true);
  });

  it("sends file problems to Game files, without a retry", () => {
    for (const line of [
      "Unsupported installed file: NFS16.exe. Nothing was changed.",
      "Installed file missing: NFS16.exe. Pass the directory containing NFS16.exe.",
    ]) {
      const r = explainRefusal(line);
      expect(r.text).toMatch(/Game files/);
      expect(r.retry).toBe(false);
    }
  });

  it("covers the registration, administrator, busy and mod pack refusals", () => {
    expect(
      explainRefusal(
        "Existing game launcher registration is missing or unsupported. Afterhours does not install or modify it.",
      ).title,
    ).toBe("The EA app isn't set up");
    expect(explainRefusal("elevated").title).toBe("Run the launcher normally");
    expect(explainRefusal("Another Afterhours session holds this data directory.").title).toBe(
      "A session is already running",
    );
    const pack = explainRefusal(
      'Frosty Mod Manager did not finish building the mod pack "Half". Launch it once from Frosty Mod Manager to build it again.',
    );
    expect(pack.title).toBe("The mod pack can't be played");
    expect(pack.text).toMatch(/did not finish/);
  });

  it("shows anything else as it came", () => {
    const r = explainRefusal("  Something new went wrong.  ");
    expect(r).toEqual({
      title: "The session didn't start",
      text: "Something new went wrong.",
      detail: "Something new went wrong.",
      retry: true,
    });
  });
});
