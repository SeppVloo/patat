const workflowRunsUrl = "https://api.github.com/repos/SeppVloo/patat/actions/workflows/pages.yml/runs?branch=master&per_page=1";
const watchers = new Map();
let nextWatcherId = 1;

async function updateStatus(watcher) {
    if (watcher.loading || document.visibilityState !== "visible") return;
    watcher.loading = true;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8000);
    try {
        const response = await fetch(workflowRunsUrl, {
            headers: { Accept: "application/vnd.github+json" },
            cache: "no-store",
            signal: controller.signal
        });
        if (!response.ok) throw new Error(`GitHub API gaf status ${response.status}`);
        const result = await response.json();
        const run = result.workflow_runs?.[0];
        if (!run) throw new Error("Geen GitHub Actions-build gevonden");
        await watcher.dotnet.invokeMethodAsync("OnBuildStatus", run.status || "unknown", run.conclusion || "", run.html_url || "", run.name || "");
    } catch (error) {
        try {
            await watcher.dotnet.invokeMethodAsync("OnBuildStatus", "unavailable", "", "", error instanceof Error ? error.message : String(error));
        } catch (callbackError) {
            console.warn("GitHub-buildstatus kon niet worden bijgewerkt", callbackError);
        }
    } finally {
        clearTimeout(timeout);
        watcher.loading = false;
    }
}

export function startBuildStatus(dotnet) {
    const id = nextWatcherId++;
    const watcher = { dotnet, loading: false, interval: 0, onVisibility: null };
    watcher.onVisibility = () => {
        if (document.visibilityState === "visible") void updateStatus(watcher);
    };
    watcher.interval = setInterval(() => void updateStatus(watcher), 300000);
    document.addEventListener("visibilitychange", watcher.onVisibility);
    watchers.set(id, watcher);
    void updateStatus(watcher);
    return id;
}

export function stopBuildStatus(id) {
    const watcher = watchers.get(id);
    if (!watcher) return;
    clearInterval(watcher.interval);
    document.removeEventListener("visibilitychange", watcher.onVisibility);
    watchers.delete(id);
}
