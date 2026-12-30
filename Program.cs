using System.Diagnostics;
using System.Net;
using System.Text;
using System.Text.Json;

namespace SPWorldGen;

internal static class Program
{
    private static readonly JsonSerializerOptions JsonOpts = new()
    {
        PropertyNamingPolicy = JsonNamingPolicy.CamelCase,
        PropertyNameCaseInsensitive = true
    };

    private static async Task<int> Main(string[] args)
    {
        Console.OutputEncoding = Encoding.UTF8;

        var port = 5140;
        var projectDir = FindProjectRoot();
        var repoPath = ResolveDefaultRepoPath(projectDir);
        var backupsPath = Path.Combine(AppContext.BaseDirectory, "backups");
        var openBrowser = false;

        // If launched from bin/Release/net10.0, keep backups right inside the SPWorldGen project folder.
        if (projectDir != null)
            backupsPath = Path.Combine(projectDir, "backups");

        for (var i = 0; i < args.Length; i++)
        {
            switch (args[i])
            {
                case "--port" when i + 1 < args.Length && int.TryParse(args[i + 1], out var p):
                    port = p;
                    i++;
                    break;
                case "--repo" when i + 1 < args.Length:
                    repoPath = args[++i];
                    break;
                case "--backups" when i + 1 < args.Length:
                    backupsPath = args[++i];
                    break;
                case "--open":
                    openBrowser = true;
                    break;
            }
        }

        var wwwroot = ResolveWwwRoot(projectDir);
        if (wwwroot == null)
        {
            Console.Error.WriteLine("ОШИБКА: не найдена папка wwwroot.");
            return 1;
        }

        var store = new YamlWorldStore(repoPath, backupsPath);
        var mapStore = new MapLayerStore();
        var renderer = new WorldRenderService(mapStore);
        var url = $"http://127.0.0.1:{port}/";

        using var listener = new HttpListener();
        listener.Prefixes.Add(url);
        try
        {
            listener.Start();
        }
        catch (HttpListenerException ex)
        {
            Console.Error.WriteLine($"Не удалось запустить сервер на {url}: {ex.Message}");
            return 1;
        }

        Console.WriteLine("╔════════════════════════════════════════════════════════════╗");
        Console.WriteLine("║  SPWorldGen — Редактор и просмотрщик генератора мира SS14  ║");
        Console.WriteLine("╚════════════════════════════════════════════════════════════╝");
        Console.WriteLine($"  Адрес:      {url}");
        Console.WriteLine($"  Репозиторий: {store.RepoPath}");
        Console.WriteLine($"  Бэкапы:     {store.BackupsDir}");
        Console.WriteLine($"  Статика:    {wwwroot}");
        Console.WriteLine("  Нажмите Ctrl+C для остановки.");
        Console.WriteLine();

        if (openBrowser)
        {
            try
            {
                Process.Start(new ProcessStartInfo(url) { UseShellExecute = true });
            }
            catch (Exception ex)
            {
                Console.WriteLine($"Не удалось автоматически открыть браузер: {ex.Message}");
            }
        }

        var cts = new CancellationTokenSource();
        Console.CancelKeyPress += (_, e) =>
        {
            e.Cancel = true;
            cts.Cancel();
            try { listener.Stop(); } catch { }
        };

        while (!cts.IsCancellationRequested)
        {
            HttpListenerContext ctx;
            try
            {
                ctx = await listener.GetContextAsync();
            }
            catch (HttpListenerException)
            {
                break;
            }
            catch (ObjectDisposedException)
            {
                break;
            }

            _ = Task.Run(() => HandleRequestAsync(ctx, store, mapStore, renderer, wwwroot));
        }

        Console.WriteLine("SPWorldGen остановлен.");
        return 0;
    }

    private static async Task HandleRequestAsync(
        HttpListenerContext ctx,
        YamlWorldStore store,
        MapLayerStore mapStore,
        WorldRenderService renderer,
        string wwwroot)
    {
        var req = ctx.Request;
        var resp = ctx.Response;
        resp.Headers["Cache-Control"] = "no-store";

        try
        {
            var path = req.Url?.AbsolutePath ?? "/";

            if (req.HttpMethod == "OPTIONS")
            {
                resp.StatusCode = 204;
                resp.Close();
                return;
            }

            if (path.StartsWith("/api/", StringComparison.OrdinalIgnoreCase))
            {
                await HandleApiAsync(req, resp, path.ToLowerInvariant(), store, mapStore, renderer);
                return;
            }

            ServeStatic(resp, wwwroot, path);
        }
        catch (Exception ex)
        {
            await WriteJsonAsync(resp, 500, new { ok = false, error = ex.Message });
        }
    }

    private static async Task HandleApiAsync(
        HttpListenerRequest req,
        HttpListenerResponse resp,
        string path,
        YamlWorldStore store,
        MapLayerStore mapStore,
        WorldRenderService renderer)
    {
        switch (path)
        {
            case "/api/state" when req.HttpMethod == "GET":
            {
                var state = store.Load();
                mapStore.SyncRoadPalette(state.RoadTypes);
                mapStore.LoadFromRepo(store.RepoPath, state.Config);
                renderer.InvalidateCache();
                await WriteJsonAsync(resp, 200, new
                {
                    ok = true,
                    state,
                    maps = mapStore.GetMeta(),
                    backups = store.ListBackups()
                });
                break;
            }

            case "/api/backups" when req.HttpMethod == "GET":
            {
                await WriteJsonAsync(resp, 200, new { ok = true, backups = store.ListBackups() });
                break;
            }

            case "/api/reload" when req.HttpMethod == "POST":
            {
                renderer.InvalidateCache();
                var state = store.Load();
                mapStore.SyncRoadPalette(state.RoadTypes);
                mapStore.LoadFromRepo(store.RepoPath, state.Config);
                await WriteJsonAsync(resp, 200, new
                {
                    ok = true,
                    state,
                    maps = mapStore.GetMeta(),
                    backups = store.ListBackups()
                });
                break;
            }

            case "/api/maps/meta" when req.HttpMethod == "GET":
            {
                await WriteJsonAsync(resp, 200, new { ok = true, maps = mapStore.GetMeta() });
                break;
            }

            case "/api/maps/image" when req.HttpMethod == "GET":
            {
                var layer = req.QueryString["layer"] ?? "continent";
                var png = mapStore.EncodeLayerPng(layer);
                if (png == null)
                {
                    resp.StatusCode = 204;
                    resp.Close();
                    return;
                }
                resp.StatusCode = 200;
                resp.ContentType = "image/png";
                resp.ContentLength64 = png.Length;
                await resp.OutputStream.WriteAsync(png);
                resp.Close();
                break;
            }

            case "/api/maps/set" when req.HttpMethod == "POST":
            {
                var body = await ReadJsonAsync<MapSetRequestDto>(req);
                if (body == null || string.IsNullOrWhiteSpace(body.Layer) || string.IsNullOrWhiteSpace(body.PngBase64))
                {
                    await WriteJsonAsync(resp, 400, new { ok = false, error = "Не задан слой или PNG данные." });
                    return;
                }
                var b64 = body.PngBase64;
                var commaIdx = b64.IndexOf(',');
                if (commaIdx >= 0)
                    b64 = b64[(commaIdx + 1)..];
                var bytes = Convert.FromBase64String(b64);
                if (body.RoadTypes != null)
                    mapStore.SyncRoadPalette(body.RoadTypes);
                var meta = mapStore.SetFromPngBytes(body.Layer, bytes);
                renderer.InvalidateCache();
                await WriteJsonAsync(resp, 200, new { ok = true, maps = meta });
                break;
            }

            case "/api/maps/clear" when req.HttpMethod == "POST":
            {
                var body = await ReadJsonAsync<MapLayerRequestDto>(req);
                if (body == null || string.IsNullOrWhiteSpace(body.Layer))
                {
                    await WriteJsonAsync(resp, 400, new { ok = false, error = "Не задан слой." });
                    return;
                }
                var meta = mapStore.ClearLayer(body.Layer);
                renderer.InvalidateCache();
                await WriteJsonAsync(resp, 200, new { ok = true, maps = meta });
                break;
            }

            case "/api/maps/capture" when req.HttpMethod == "POST":
            {
                var body = await ReadJsonAsync<MapCaptureRequestDto>(req);
                if (body == null || string.IsNullOrWhiteSpace(body.Layer) || body.Config == null)
                {
                    await WriteJsonAsync(resp, 400, new { ok = false, error = "Не задан слой или конфиг." });
                    return;
                }
                var meta = renderer.CaptureLayerFromProcedural(
                    body.Layer,
                    body.Size <= 0 ? 256 : body.Size,
                    body.Config,
                    body.Biomes ?? new List<BiomeDto>(),
                    body.Seed,
                    body.StaticBoxes,
                    body.RiverAnchors,
                    body.PoiPresets);
                await WriteJsonAsync(resp, 200, new { ok = true, maps = meta });
                break;
            }

            case "/api/save" when req.HttpMethod == "POST":
            {
                var body = await ReadJsonAsync<SaveRequestDto>(req);
                if (body == null || body.Config == null)
                {
                    await WriteJsonAsync(resp, 400, new { ok = false, error = "Пустой запрос сохранения." });
                    return;
                }

                if (body.RoadTypes != null)
                    mapStore.SyncRoadPalette(body.RoadTypes);
                // Persist active PNG layers first so world_gen_configs.yml references the exact saved paths.
                var (savedMaps, mapBackupDir) = mapStore.SaveActiveToRepo(store.RepoPath, store.BackupsDir, body.Config);
                var result = store.Save(
                    body.Config,
                    body.Biomes ?? new List<BiomeDto>(),
                    body.PoiPresets ?? new List<PoiPresetDto>(),
                    body.SaveConfig,
                    body.SaveBiomes,
                    body.SavePois,
                    body.TileColors,
                    body.CustomBiomeSlots,
                    body.BridgeOverrides,
                    body.ZoneRotations,
                    body.RoadTypes,
                    body.RoadColorHex);

                if (savedMaps.Count > 0)
                {
                    result.SavedFiles.AddRange(savedMaps.Select(m => $"WorldGen/Maps/{m}"));
                    result.Message = $"Сохранено: {string.Join(", ", result.SavedFiles)}. Бэкап: {result.BackupDir}";
                }

                renderer.InvalidateCache();
                await WriteJsonAsync(resp, 200, new
                {
                    ok = true,
                    result,
                    config = body.Config,
                    maps = mapStore.GetMeta(),
                    backups = store.ListBackups()
                });
                break;
            }

            case "/api/render" when req.HttpMethod == "POST":
            {
                var body = await ReadJsonAsync<RenderRequestDto>(req);
                if (body == null)
                {
                    await WriteJsonAsync(resp, 400, new { ok = false, error = "Пустой запрос рендера." });
                    return;
                }

                var (rgba, stats) = renderer.Render(body);
                var statsJson = JsonSerializer.Serialize(stats, JsonOpts);
                resp.StatusCode = 200;
                resp.ContentType = "application/octet-stream";
                resp.ContentLength64 = rgba.Length;
                resp.Headers["X-SPWG-Stats"] = Convert.ToBase64String(Encoding.UTF8.GetBytes(statsJson));
                await resp.OutputStream.WriteAsync(rgba);
                resp.Close();
                break;
            }

            case "/api/overlays" when req.HttpMethod == "POST":
            {
                var body = await ReadJsonAsync<OverlaysRequestDto>(req);
                if (body == null)
                {
                    await WriteJsonAsync(resp, 400, new { ok = false, error = "Пустой запрос оверлеев." });
                    return;
                }

                var data = renderer.GetOverlays(body);
                await WriteJsonAsync(resp, 200, data);
                break;
            }

            case "/api/features" when req.HttpMethod == "GET":
            {
                var token = req.QueryString["token"] ?? string.Empty;
                var features = renderer.GetFeatures(token);
                await WriteJsonAsync(resp, 200, new { ok = true, features });
                break;
            }

            case "/api/inspect" when req.HttpMethod == "POST":
            {
                var body = await ReadJsonAsync<InspectRequestDto>(req);
                if (body == null)
                {
                    await WriteJsonAsync(resp, 400, new { ok = false, error = "Пустой запрос инспектора." });
                    return;
                }

                var data = renderer.InspectTile(body);
                await WriteJsonAsync(resp, 200, new { ok = true, tile = data });
                break;
            }

            case "/api/command" when req.HttpMethod == "POST":
            {
                var body = await ReadJsonAsync<CommandRequestDto>(req);
                var radius = Math.Max(24, (int)MathF.Round(body?.IslandRadius ?? 768f));
                var seed = body?.Seed ?? 1337;
                var maxRange = Math.Max(radius + 256, body?.MaxRange ?? Math.Max(5000, radius * 2));
                var ghostRadius = Math.Clamp(body?.GhostRadius ?? 4, 0, 12);
                var safeId = new string((body?.ConfigId ?? "MedievalDefaultWorldGen")
                    .Where(ch => char.IsLetterOrDigit(ch) || ch == '_' || ch == '-')
                    .ToArray());
                if (string.IsNullOrEmpty(safeId))
                    safeId = "MedievalDefaultWorldGen";
                var cmd = $"mwgen_testmap 10 {radius} {seed} {maxRange}";
                var mapCmd = $"mwgen_mapmode 10 {radius} {seed} {maxRange} {ghostRadius} {safeId}";
                var saveCmd = $"mwgen_savemap /Maps/Imperial/Medieval/{safeId}.yml";
                var regenCmd = $"mwgen_regen {seed}";
                await WriteJsonAsync(resp, 200, new
                {
                    ok = true,
                    command = cmd,
                    mapCommand = mapCmd,
                    saveCommand = saveCmd,
                    regenCommand = regenCmd,
                    continentSize = radius * 2,
                    borderSize = maxRange * 2,
                    chunksAcross = (int)MathF.Ceiling((radius * 2f) / 16f)
                });
                break;
            }

            default:
                await WriteJsonAsync(resp, 404, new { ok = false, error = $"Неизвестный маршрут: {path}" });
                break;
        }
    }

    private sealed class MapLayerRequestDto
    {
        public string? Layer { get; set; }
    }

    private sealed class MapSetRequestDto
    {
        public string? Layer { get; set; }
        public string? PngBase64 { get; set; }
        public List<RoadTypeDto>? RoadTypes { get; set; }
    }

    private sealed class MapCaptureRequestDto
    {
        public string? Layer { get; set; }
        public int Size { get; set; } = 256;
        public WorldGenConfigDto? Config { get; set; }
        public List<BiomeDto>? Biomes { get; set; }
        public int Seed { get; set; } = 1337;
        public List<StaticBoxInputDto>? StaticBoxes { get; set; }
        public List<RiverAnchorInputDto>? RiverAnchors { get; set; }
        public List<PoiPresetDto>? PoiPresets { get; set; }
    }

    private sealed class SaveRequestDto
    {
        public WorldGenConfigDto? Config { get; set; }
        public List<BiomeDto>? Biomes { get; set; }
        public List<PoiPresetDto>? PoiPresets { get; set; }
        public bool SaveConfig { get; set; } = true;
        public bool SaveBiomes { get; set; } = true;
        public bool SavePois { get; set; } = true;
        public Dictionary<string, string>? TileColors { get; set; }
        public List<CustomBiomeSlotDto>? CustomBiomeSlots { get; set; }
        public List<BridgeOverrideDto>? BridgeOverrides { get; set; }
        public List<RoadTypeDto>? RoadTypes { get; set; }
        public string? RoadColorHex { get; set; }
        public Dictionary<string, float>? ZoneRotations { get; set; }
    }

    private sealed class CommandRequestDto
    {
        public float IslandRadius { get; set; } = 768f;
        public int Seed { get; set; } = 1337;
        public int? MaxRange { get; set; }
        public int? GhostRadius { get; set; }
        public string? ConfigId { get; set; }
    }

    private static void ServeStatic(HttpListenerResponse resp, string wwwroot, string urlPath)
    {
        var rel = urlPath == "/" ? "index.html" : urlPath.TrimStart('/');
        var full = Path.GetFullPath(Path.Combine(wwwroot, rel.Replace('/', Path.DirectorySeparatorChar)));
        var rootFull = Path.GetFullPath(wwwroot);

        if (!full.StartsWith(rootFull, StringComparison.OrdinalIgnoreCase) || !File.Exists(full))
        {
            resp.StatusCode = 404;
            var msg = Encoding.UTF8.GetBytes("404 Not Found");
            resp.OutputStream.Write(msg);
            resp.Close();
            return;
        }

        var ext = Path.GetExtension(full).ToLowerInvariant();
        resp.ContentType = ext switch
        {
            ".html" => "text/html; charset=utf-8",
            ".css" => "text/css; charset=utf-8",
            ".js" => "application/javascript; charset=utf-8",
            ".json" => "application/json; charset=utf-8",
            ".svg" => "image/svg+xml",
            ".png" => "image/png",
            ".ico" => "image/x-icon",
            _ => "application/octet-stream"
        };

        var bytes = File.ReadAllBytes(full);
        resp.StatusCode = 200;
        resp.ContentLength64 = bytes.Length;
        resp.OutputStream.Write(bytes);
        resp.Close();
    }

    private static async Task<T?> ReadJsonAsync<T>(HttpListenerRequest req)
    {
        using var reader = new StreamReader(req.InputStream, Encoding.UTF8);
        var text = await reader.ReadToEndAsync();
        if (string.IsNullOrWhiteSpace(text))
            return default;
        return JsonSerializer.Deserialize<T>(text, JsonOpts);
    }

    private static async Task WriteJsonAsync(HttpListenerResponse resp, int status, object payload)
    {
        var bytes = JsonSerializer.SerializeToUtf8Bytes(payload, JsonOpts);
        resp.StatusCode = status;
        resp.ContentType = "application/json; charset=utf-8";
        resp.ContentLength64 = bytes.Length;
        await resp.OutputStream.WriteAsync(bytes);
        resp.Close();
    }

    private static string ResolveDefaultRepoPath(string? projectDir)
    {
        static bool HasWorldGenConfigs(string root) =>
            File.Exists(Path.Combine(root, "Resources", "Prototypes", "Imperial", "Medieval", "WorldGen", "world_gen_configs.yml"));

        var baseRoot = projectDir ?? AppContext.BaseDirectory;
        var siblingRepo = Path.GetFullPath(Path.Combine(baseRoot, "..", "SW-public-zak"));
        if (HasWorldGenConfigs(siblingRepo))
            return siblingRepo;

        var bundledData = Path.Combine(baseRoot, "Data");
        if (HasWorldGenConfigs(bundledData))
            return bundledData;

        var appData = Path.Combine(AppContext.BaseDirectory, "Data");
        if (HasWorldGenConfigs(appData))
            return appData;

        Console.WriteLine($"[WARN] Не найдены YAML-конфиги WorldGen ни в '{siblingRepo}', ни в '{bundledData}'. Укажите путь вручную через --repo <путь>.");
        return Directory.Exists(bundledData) ? bundledData : siblingRepo;
    }

    private static string? FindProjectRoot()
    {
        var dir = new DirectoryInfo(AppContext.BaseDirectory);
        for (var i = 0; i < 6 && dir != null; i++)
        {
            if (File.Exists(Path.Combine(dir.FullName, "SPWorldGen.csproj")))
                return dir.FullName;
            dir = dir.Parent;
        }
        return null;
    }

    private static string? ResolveWwwRoot(string? projectDir)
    {
        var candidates = new[]
        {
            projectDir != null ? Path.Combine(projectDir, "wwwroot") : null,
            Path.Combine(AppContext.BaseDirectory, "wwwroot"),
            Path.Combine(Directory.GetCurrentDirectory(), "wwwroot")
        };

        return candidates.FirstOrDefault(p => !string.IsNullOrEmpty(p) && Directory.Exists(p));
    }
}
