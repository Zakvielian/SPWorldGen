using System.Diagnostics;
using System.Numerics;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using Content.Server.Imperial.Medieval.WorldGen;
using Content.Shared.Imperial.Medieval.WorldGen;

namespace SPWorldGen;

public sealed class StaticBoxInputDto
{
    public string Name { get; set; } = string.Empty;
    public string Shape { get; set; } = "Rect";
    public float MinX { get; set; }
    public float MinY { get; set; }
    public float MaxX { get; set; }
    public float MaxY { get; set; }
    public bool RegisterHub { get; set; } = true;
}

public sealed class RiverAnchorInputDto
{
    public string GroupId { get; set; } = "MainRiver";
    public string Role { get; set; } = "Waypoint";
    public int Order { get; set; }
    public float X { get; set; }
    public float Y { get; set; }
    public float Width { get; set; } = 6f;
    public float CaptureRadius { get; set; } = 48f;
    public float WarpAmplitude { get; set; } = 10f;
}

public sealed class RenderRequestDto
{
    public WorldGenConfigDto Config { get; set; } = new();
    public List<BiomeDto> Biomes { get; set; } = new();
    public int Seed { get; set; } = 1337;
    public string ViewMode { get; set; } = "biomes";
    public float MinX { get; set; } = -900f;
    public float MaxX { get; set; } = 900f;
    public float MinY { get; set; } = -900f;
    public float MaxY { get; set; } = 900f;
    public int Width { get; set; } = 640;
    public int Height { get; set; } = 640;
    public bool ForceExact { get; set; }
    public List<StaticBoxInputDto> StaticBoxes { get; set; } = new();
    public List<RiverAnchorInputDto> RiverAnchors { get; set; } = new();
    public List<FixedPoiDto>? FixedPois { get; set; }
    public List<PoiPresetDto>? PoiPresets { get; set; }
    public Dictionary<string, string>? TileColors { get; set; }
    public List<CustomBiomeSlotDto>? CustomBiomeSlots { get; set; }
    public List<BridgeOverrideDto>? BridgeOverrides { get; set; }
    public List<RoadTypeDto>? RoadTypes { get; set; }
    public string? RoadColorHex { get; set; }
    public Dictionary<string, float>? ZoneRotations { get; set; }
}

public sealed class OverlaysRequestDto
{
    public WorldGenConfigDto Config { get; set; } = new();
    public List<BiomeDto> Biomes { get; set; } = new();
    public int Seed { get; set; } = 1337;
    public string? KnownGenVersion { get; set; }
    public List<StaticBoxInputDto> StaticBoxes { get; set; } = new();
    public List<RiverAnchorInputDto> RiverAnchors { get; set; } = new();
    public List<PoiPresetDto>? PoiPresets { get; set; }
    public List<CustomBiomeSlotDto>? CustomBiomeSlots { get; set; }
    public List<BridgeOverrideDto>? BridgeOverrides { get; set; }
    public List<RoadTypeDto>? RoadTypes { get; set; }
    public string? RoadColorHex { get; set; }
    public Dictionary<string, float>? ZoneRotations { get; set; }
}

public sealed class InspectRequestDto
{
    public WorldGenConfigDto Config { get; set; } = new();
    public List<BiomeDto> Biomes { get; set; } = new();
    public int Seed { get; set; } = 1337;
    public int TileX { get; set; }
    public int TileY { get; set; }
    public List<StaticBoxInputDto> StaticBoxes { get; set; } = new();
    public List<RiverAnchorInputDto> RiverAnchors { get; set; } = new();
    public List<PoiPresetDto>? PoiPresets { get; set; }
    public List<CustomBiomeSlotDto>? CustomBiomeSlots { get; set; }
    public List<BridgeOverrideDto>? BridgeOverrides { get; set; }
    public List<RoadTypeDto>? RoadTypes { get; set; }
    public string? RoadColorHex { get; set; }
    public Dictionary<string, float>? ZoneRotations { get; set; }
}

public sealed class FeaturePointDto
{
    public int X { get; set; }
    public int Y { get; set; }
    public string Proto { get; set; } = string.Empty;
    public string Kind { get; set; } = "other";
    public float AngleDeg { get; set; }
    public bool Blocks { get; set; }
    public bool Anchor { get; set; }
}

public sealed class RenderStatsDto
{
    public string GenVersion { get; set; } = string.Empty;
    public int Seed { get; set; }
    public double GenMs { get; set; }
    public double RenderMs { get; set; }
    public bool ExactMode { get; set; }
    public int SpanTilesX { get; set; }
    public int SpanTilesY { get; set; }
    public int RiverCount { get; set; }
    public int CapturedTributaries { get; set; }
    public int BridgeCount { get; set; }
    public int RiverSegmentCount { get; set; }
    public int RoadSegmentCount { get; set; }
    public float IslandRadius { get; set; }
    public float MaxLandRadius { get; set; }
    public int MaxOuterWaterBand { get; set; }
    public int FeatureCount { get; set; }
    public string FeatureToken { get; set; } = string.Empty;
    public bool FeaturesTruncated { get; set; }
    public Dictionary<string, float> BiomePct { get; set; } = new();
}

public sealed class WorldRenderService
{
    private readonly object _lock = new();
    private readonly MapLayerStore _mapStore;
    private string _cachedVersion = string.Empty;
    private MedievalWorldGenerator? _cachedGen;
    private double _cachedGenMs;
    private List<MedievalWorldGenZone> _cachedStaticZones = new();

    private string _lastFeatureToken = string.Empty;
    private List<FeaturePointDto> _lastFeatures = new();
    private readonly JsonSerializerOptions _jsonOpts = new() { PropertyNamingPolicy = JsonNamingPolicy.CamelCase };

    public WorldRenderService(MapLayerStore mapStore)
    {
        _mapStore = mapStore;
    }

    public void InvalidateCache()
    {
        lock (_lock)
        {
            _cachedVersion = string.Empty;
            _cachedGen = null;
            _lastFeatureToken = string.Empty;
            _lastFeatures.Clear();
        }
    }

    private (MedievalWorldGenerator Gen, string Version, double GenMs, List<MedievalWorldGenZone> StaticZones) GetOrBuildGenerator(
        WorldGenConfigDto config,
        List<BiomeDto> biomes,
        int seed,
        List<StaticBoxInputDto> staticBoxes,
        List<RiverAnchorInputDto> riverAnchors,
        List<PoiPresetDto>? poiPresets,
        List<CustomBiomeSlotDto>? customSlots = null,
        List<BridgeOverrideDto>? bridgeOverrides = null,
        Dictionary<string, float>? zoneRotations = null,
        List<RoadTypeDto>? roadTypes = null)
    {
        YamlWorldStore.SyncCustomBiomePalette(customSlots);
        _mapStore.SyncRoadPalette(roadTypes);
        var imageMaps = _mapStore.BuildSnapshot();
        var keyObj = new
        {
            config,
            biomes,
            seed,
            staticBoxes,
            riverAnchors,
            poiPresets,
            customSlots,
            bridgeOverrides,
            zoneRotations,
            roadTypes,
            mapsVersion = imageMaps?.VersionTag ?? ""
        };
        var keyJson = JsonSerializer.Serialize(keyObj, _jsonOpts);
        var hashBytes = SHA256.HashData(Encoding.UTF8.GetBytes(keyJson));
        var version = Convert.ToHexString(hashBytes, 0, 8);

        if (_cachedGen != null && string.Equals(_cachedVersion, version, StringComparison.Ordinal))
            return (_cachedGen, _cachedVersion, _cachedGenMs, _cachedStaticZones);

        var sw = Stopwatch.StartNew();
        var cfgProto = YamlWorldStore.ToConfigPrototype(config, customSlots);
        var biomeMap = YamlWorldStore.ToBiomePrototypeMap(config, biomes, customSlots);
        var gen = new MedievalWorldGenerator(cfgProto, seed, Vector2.Zero, biomeMap, imageMaps: imageMaps);
        var zones = ApplyWorldExtras(gen, cfgProto, config, staticBoxes, riverAnchors, poiPresets, bridgeOverrides, zoneRotations, roadTypes);

        sw.Stop();
        _cachedVersion = version;
        _cachedGen = gen;
        _cachedGenMs = sw.Elapsed.TotalMilliseconds;
        _cachedStaticZones = zones;
        return (gen, version, _cachedGenMs, zones);
    }

    private static float LookupZoneRotation(Dictionary<string, float>? map, string? id, string? name, string prefix, int index)
    {
        if (map == null || map.Count == 0)
            return 0f;
        if (!string.IsNullOrWhiteSpace(id) && map.TryGetValue(id.Trim(), out var rById))
            return rById;
        if (!string.IsNullOrWhiteSpace(name) && map.TryGetValue($"{prefix}:{name.Trim()}", out var rByName))
            return rByName;
        if (map.TryGetValue($"{prefix}:{index}", out var rByIdx))
            return rByIdx;
        return 0f;
    }

    private static List<MedievalWorldGenZone> ApplyWorldExtras(
        MedievalWorldGenerator gen,
        MedievalWorldGenConfigPrototype cfgProto,
        WorldGenConfigDto config,
        List<StaticBoxInputDto>? staticBoxes,
        List<RiverAnchorInputDto>? riverAnchors,
        List<PoiPresetDto>? poiPresets,
        List<BridgeOverrideDto>? bridgeOverrides = null,
        Dictionary<string, float>? zoneRotations = null,
        List<RoadTypeDto>? roadTypes = null)
    {
        var runtimeZones = new List<MedievalWorldGenZone>();
        var runtimeExclusions = new List<MedievalWorldGenZone>();
        var hubs = new List<Vector2>();

        gen.SetEditorZoneRotations(zoneRotations);

        if (roadTypes != null && roadTypes.Count > 0)
        {
            var rtList = new List<MedievalRoadTypeData>(roadTypes.Count);
            foreach (var rt in roadTypes)
            {
                if (rt == null || string.IsNullOrWhiteSpace(rt.Id) || rt.ByteId == 0 || rt.ByteId == byte.MaxValue)
                    continue;
                YamlWorldStore.ParseHexColor(rt.ColorHex, out var r, out var g, out var b);
                rtList.Add(new MedievalRoadTypeData(
                    rt.Id.Trim(),
                    rt.ByteId,
                    rt.Name ?? string.Empty,
                    rt.Tile ?? "FloorDirt",
                    rt.EdgeTile ?? string.Empty,
                    string.IsNullOrWhiteSpace(rt.ColorHex) ? "#8c6239" : rt.ColorHex.Trim(),
                    r, g, b,
                    string.IsNullOrWhiteSpace(rt.BridgeKind) ? "Auto" : rt.BridgeKind.Trim()));
            }
            gen.SetRoadTypes(rtList);
        }
        else
        {
            gen.SetRoadTypes(null);
        }

        if (bridgeOverrides != null && bridgeOverrides.Count > 0)
        {
            var ovList = new List<MedievalBridgeOverrideData>(bridgeOverrides.Count);
            foreach (var bo in bridgeOverrides)
            {
                if (bo == null || string.IsNullOrWhiteSpace(bo.Id))
                    continue;
                ovList.Add(new MedievalBridgeOverrideData(
                    bo.Id.Trim(),
                    bo.X,
                    bo.Y,
                    bo.Disabled,
                    string.IsNullOrWhiteSpace(bo.Kind) ? "Auto" : bo.Kind.Trim(),
                    string.IsNullOrWhiteSpace(bo.Orientation) ? "Auto" : bo.Orientation.Trim(),
                    bo.WidthTiles,
                    bo.ArchOffsetTiles,
                    bo.RotationDegrees));
            }
            gen.SetBridgeOverrides(ovList);
        }
        else
        {
            gen.SetBridgeOverrides(null);
        }

        // Auto-padding around YAML static zones (the zones themselves are loaded in MedievalWorldGenerator ctor).
        for (var i = 0; i < config.StaticZones.Count; i++)
        {
            var sz = config.StaticZones[i];
            var minX = MathF.Min(sz.MinX, sz.MaxX);
            var maxX = MathF.Max(sz.MinX, sz.MaxX);
            var minY = MathF.Min(sz.MinY, sz.MaxY);
            var maxY = MathF.Max(sz.MinY, sz.MaxY);
            if (maxX - minX < 1f || maxY - minY < 1f)
                continue;
            var isEllipse = string.Equals(sz.Shape, "Ellipse", StringComparison.OrdinalIgnoreCase);
            var rot = LookupZoneRotation(zoneRotations, sz.Id, sz.Name, "zone", i);
            var zone = new MedievalWorldGenZone(new Box2(minX, minY, maxX, maxY), isEllipse, sz.Name ?? string.Empty, rot);
            runtimeExclusions.Add(zone.Expanded(cfgProto.RiverStaticChunkPadding));
        }

        if (staticBoxes != null)
        {
            foreach (var sb in staticBoxes)
            {
                var minX = MathF.Min(sb.MinX, sb.MaxX);
                var maxX = MathF.Max(sb.MinX, sb.MaxX);
                var minY = MathF.Min(sb.MinY, sb.MaxY);
                var maxY = MathF.Max(sb.MinY, sb.MaxY);
                if (maxX - minX < 1f || maxY - minY < 1f)
                    continue;
                var isEllipse = string.Equals(sb.Shape, "Ellipse", StringComparison.OrdinalIgnoreCase);
                var zone = new MedievalWorldGenZone(new Box2(minX, minY, maxX, maxY), isEllipse, sb.Name ?? string.Empty);
                runtimeZones.Add(zone);
                runtimeExclusions.Add(zone.Expanded(cfgProto.RiverStaticChunkPadding));
                if (sb.RegisterHub)
                    hubs.Add(zone.Bounds.Center);
            }
        }

        // Also simulate fixedPois footprint/exclusions/gates if matching presets exist.
        if (poiPresets != null && config.FixedPois.Count > 0)
        {
            var presetById = poiPresets
                .Where(p => !string.IsNullOrWhiteSpace(p.Id))
                .ToDictionary(p => p.Id.Trim(), StringComparer.Ordinal);
            foreach (var fp in config.FixedPois)
            {
                if (!presetById.TryGetValue(fp.Preset?.Trim() ?? string.Empty, out var preset))
                    continue;
                var r = MathF.Max(4f, preset.FootprintRadius);
                var center = new Vector2(fp.X, fp.Y);
                var box = new Box2(center.X - r, center.Y - r, center.X + r, center.Y + r);
                var zone = new MedievalWorldGenZone(box, IsEllipse: false, Name: fp.Preset ?? string.Empty);
                if (preset.MarkAsStatic)
                    runtimeZones.Add(zone);
                runtimeExclusions.Add(zone.Expanded(MathF.Max(0f, preset.RiverExclusionPadding)));
                if (preset.RegisterAsRoadHub)
                {
                    if (preset.RoadGateOffsets.Count > 0)
                    {
                        var rad = fp.RotationDegrees * (MathF.PI / 180f);
                        var cos = MathF.Cos(rad);
                        var sin = MathF.Sin(rad);
                        foreach (var g in preset.RoadGateOffsets)
                        {
                            var gx = g.X * cos - g.Y * sin;
                            var gy = g.X * sin + g.Y * cos;
                            hubs.Add(new Vector2(center.X + gx, center.Y + gy));
                        }
                    }
                    else
                    {
                        hubs.Add(center);
                    }
                }
            }
        }

        if (runtimeZones.Count > 0)
            gen.SetStaticChunkZones(runtimeZones);
        if (runtimeExclusions.Count > 0)
            gen.SetRiverExclusionZoneShapes(runtimeExclusions);

        if (riverAnchors != null && riverAnchors.Count > 0)
        {
            var nodes = new List<MedievalRiverNodeData>(riverAnchors.Count);
            foreach (var a in riverAnchors)
            {
                if (!Enum.TryParse<MedievalRiverAnchorRole>(a.Role, ignoreCase: true, out var role))
                    role = MedievalRiverAnchorRole.Waypoint;
                nodes.Add(new MedievalRiverNodeData(
                    string.IsNullOrWhiteSpace(a.GroupId) ? "MainRiver" : a.GroupId.Trim(),
                    role,
                    a.Order,
                    new Vector2(a.X, a.Y),
                    MathF.Max(4f, a.Width),
                    MathF.Max(4f, a.CaptureRadius),
                    MathF.Max(0f, a.WarpAmplitude)));
            }
            gen.RebuildRiverNetwork(nodes);
        }
        else if (zoneRotations != null && zoneRotations.Values.Any(v => MathF.Abs(v) > 0.05f))
        {
            gen.RebuildRiverNetwork(Array.Empty<MedievalRiverNodeData>());
        }

        // Always rebuild road network, coverage zones, painted ambient placements & spawn curves after zones/rivers update.
        gen.RebuildRoadNetwork(hubs);
        gen.RebuildCoveragePlacements();
        gen.RebuildAmbientPlacements();
        gen.RebuildSpawnCurvePlacements();

        return runtimeZones;
    }

    public (byte[] Rgba, RenderStatsDto Stats) Render(RenderRequestDto req)
    {
        var outW = Math.Clamp(req.Width, 64, 1280);
        var outH = Math.Clamp(req.Height, 64, 1280);
        var minX = MathF.Min(req.MinX, req.MaxX);
        var maxX = MathF.Max(req.MinX, req.MaxX);
        var minY = MathF.Min(req.MinY, req.MaxY);
        var maxY = MathF.Max(req.MinY, req.MaxY);
        if (maxX - minX < 1f) maxX = minX + 1f;
        if (maxY - minY < 1f) maxY = minY + 1f;

        lock (_lock)
        {
            var (gen, version, genMs, _) = GetOrBuildGenerator(
                req.Config, req.Biomes, req.Seed, req.StaticBoxes, req.RiverAnchors, req.PoiPresets,
                req.CustomBiomeSlots, req.BridgeOverrides, req.ZoneRotations, req.RoadTypes);

            var sw = Stopwatch.StartNew();
            var tMinX = (int)MathF.Floor(minX);
            var tMaxX = (int)MathF.Ceiling(maxX);
            var tMinY = (int)MathF.Floor(minY);
            var tMaxY = (int)MathF.Ceiling(maxY);
            var spanX = Math.Max(1, tMaxX - tMinX);
            var spanY = Math.Max(1, tMaxY - tMinY);

            var maxExactSpan = req.ForceExact ? 768 : 420;
            var tilesPerPxX = (maxX - minX) / outW;
            var tilesPerPxY = (maxY - minY) / outH;
            var useExact = spanX <= maxExactSpan && spanY <= maxExactSpan &&
                           (req.ForceExact || MathF.Max(tilesPerPxX, tilesPerPxY) <= 1.35f);

            var rgba = new byte[outW * outH * 4];
            var biomeCounts = new int[256];
            var totalSamples = 0;
            var mode = (req.ViewMode ?? "biomes").Trim().ToLowerInvariant();
            var features = new List<FeaturePointDto>();
            var featuresTruncated = false;
            var featureToken = string.Empty;

            if (useExact)
            {
                var plan = gen.GenerateRegionPlan(new Vector2i(tMinX, tMinY), spanX, spanY);
                var biomeColorLut = BuildBiomeColorLookup(req.Config, req.Biomes, req.CustomBiomeSlots);
                var tileColorLut = BuildTileColorLookup(req.TileColors);
                var roadColorLut = BuildRoadColorLookup(req.RoadTypes, req.TileColors);
                var defaultRoadRgb = ParseRoadDefaultRgb(req.RoadColorHex, req.Config.RoadTile, tileColorLut);
                var samples = plan.Samples;
                for (var py = 0; py < outH; py++)
                {
                    // SS14 world Y+ points North (top of canvas).
                    var wy = maxY - (py + 0.5f) * tilesPerPxY;
                    var ty = Math.Clamp((int)MathF.Floor(wy) - tMinY, 0, spanY - 1);
                    var rowBase = ty * spanX;
                    var outRow = py * outW * 4;
                    for (var px = 0; px < outW; px++)
                    {
                        var wx = minX + (px + 0.5f) * tilesPerPxX;
                        var tx = Math.Clamp((int)MathF.Floor(wx) - tMinX, 0, spanX - 1);
                        ref readonly var s = ref samples[rowBase + tx];
                        var (r, g, b) = SampleToRgb(in s, mode, gen.IslandRadius, gen.MaxOuterWaterBand, biomeColorLut, tileColorLut, roadColorLut, defaultRoadRgb);
                        var idx = outRow + px * 4;
                        rgba[idx] = r;
                        rgba[idx + 1] = g;
                        rgba[idx + 2] = b;
                        rgba[idx + 3] = 255;

                        var bi = (int)s.Biome;
                        if ((uint)bi < 256u)
                        {
                            biomeCounts[bi]++;
                            totalSamples++;
                        }
                    }
                }

                const int maxFeatures = 6500;
                for (var i = 0; i < plan.Features.Count; i++)
                {
                    if (features.Count >= maxFeatures)
                    {
                        featuresTruncated = true;
                        break;
                    }
                    var f = plan.Features[i];
                    features.Add(new FeaturePointDto
                    {
                        X = tMinX + f.LocalTile.X,
                        Y = tMinY + f.LocalTile.Y,
                        Proto = f.PrototypeId,
                        Kind = ClassifyFeature(f.PrototypeId),
                        AngleDeg = (float)f.Rotation.Degrees,
                        Blocks = f.BlocksSpawn,
                        Anchor = f.Anchor
                    });
                }

                featureToken = $"{version}_{tMinX}_{tMinY}_{spanX}_{spanY}";
                _lastFeatureToken = featureToken;
                _lastFeatures = features;
            }
            else
            {
                // Overview mode: sample 1 value per output pixel in parallel (SampleTile is pure read-only).
                var biomeColorLut = BuildBiomeColorLookup(req.Config, req.Biomes, req.CustomBiomeSlots);
                var tileColorLut = BuildTileColorLookup(req.TileColors);
                var roadColorLut = BuildRoadColorLookup(req.RoadTypes, req.TileColors);
                var defaultRoadRgb = ParseRoadDefaultRgb(req.RoadColorHex, req.Config.RoadTile, tileColorLut);
                var perRowCounts = new int[outH][];
                Parallel.For(0, outH, py =>
                {
                    var localCounts = new int[256];
                    var wy = maxY - (py + 0.5f) * tilesPerPxY;
                    var ty = (int)MathF.Floor(wy);
                    var outRow = py * outW * 4;
                    for (var px = 0; px < outW; px++)
                    {
                        var wx = minX + (px + 0.5f) * tilesPerPxX;
                        var tx = (int)MathF.Floor(wx);
                        var s = gen.SampleTile(new Vector2i(tx, ty));
                        var (r, g, b) = SampleToRgb(in s, mode, gen.IslandRadius, gen.MaxOuterWaterBand, biomeColorLut, tileColorLut, roadColorLut, defaultRoadRgb);
                        var idx = outRow + px * 4;
                        rgba[idx] = r;
                        rgba[idx + 1] = g;
                        rgba[idx + 2] = b;
                        rgba[idx + 3] = 255;

                        var bi = (int)s.Biome;
                        if ((uint)bi < 256u)
                            localCounts[bi]++;
                    }
                    perRowCounts[py] = localCounts;
                });

                for (var py = 0; py < outH; py++)
                {
                    var lc = perRowCounts[py];
                    for (var bi = 0; bi < 256; bi++)
                    {
                        var c = lc[bi];
                        if (c > 0)
                        {
                            biomeCounts[bi] += c;
                            totalSamples += c;
                        }
                    }
                }
            }

            sw.Stop();

            var biomePct = new Dictionary<string, float>();
            if (totalSamples > 0)
            {
                foreach (var val in Enum.GetValues<MedievalWorldGenBiome>())
                {
                    var cnt = biomeCounts[(int)val];
                    if (cnt > 0)
                        biomePct[val.ToString()] = MathF.Round(cnt * 100f / totalSamples, 1);
                }
                if (req.CustomBiomeSlots != null)
                {
                    foreach (var cs in req.CustomBiomeSlots)
                    {
                        var cnt = biomeCounts[cs.ByteId];
                        if (cnt > 0 && !string.IsNullOrWhiteSpace(cs.Id))
                            biomePct[cs.Id] = MathF.Round(cnt * 100f / totalSamples, 1);
                    }
                }
            }

            var stats = new RenderStatsDto
            {
                GenVersion = version,
                Seed = gen.Seed,
                GenMs = Math.Round(genMs, 1),
                RenderMs = Math.Round(sw.Elapsed.TotalMilliseconds, 1),
                ExactMode = useExact,
                SpanTilesX = spanX,
                SpanTilesY = spanY,
                RiverCount = gen.ProceduralRiverCountActive,
                CapturedTributaries = gen.CapturedTributaryCount,
                BridgeCount = gen.BridgeCount,
                RiverSegmentCount = gen.RiverSegments.Count,
                RoadSegmentCount = gen.RoadSegments.Count,
                IslandRadius = gen.IslandRadius,
                MaxLandRadius = MathF.Max(12f, gen.IslandRadius - gen.MaxOuterWaterBand - 1f),
                MaxOuterWaterBand = gen.MaxOuterWaterBand,
                FeatureCount = features.Count,
                FeatureToken = featureToken,
                FeaturesTruncated = featuresTruncated,
                BiomePct = biomePct
            };

            return (rgba, stats);
        }
    }

    public object GetOverlays(OverlaysRequestDto req)
    {
        lock (_lock)
        {
            var (gen, version, genMs, staticBoxes) = GetOrBuildGenerator(
                req.Config, req.Biomes, req.Seed, req.StaticBoxes, req.RiverAnchors, req.PoiPresets,
                req.CustomBiomeSlots, req.BridgeOverrides, req.ZoneRotations, req.RoadTypes);

            if (!string.IsNullOrEmpty(req.KnownGenVersion) &&
                string.Equals(req.KnownGenVersion, version, StringComparison.Ordinal))
            {
                return new { unchanged = true, genVersion = version };
            }

            var rivers = new List<float[]>(gen.RiverSegments.Count);
            foreach (var seg in gen.RiverSegments)
                rivers.Add([seg.Start.X, seg.Start.Y, seg.End.X, seg.End.Y, seg.StartHalfWidth, seg.EndHalfWidth]);

            var roads = new List<float[]>(gen.RoadSegments.Count);
            foreach (var seg in gen.RoadSegments)
                roads.Add([seg.Start.X, seg.Start.Y, seg.End.X, seg.End.Y, (float)seg.BridgeKind]);

            var bridges = new List<object>(gen.Bridges.Count);
            foreach (var br in gen.Bridges)
            {
                bridges.Add(new
                {
                    minX = br.MinTileX,
                    minY = br.MinTileY,
                    maxX = br.MaxTileX,
                    maxY = br.MaxTileY,
                    horiz = br.IsHorizontal,
                    kind = br.Kind.ToString(),
                    arch = br.ArchOffsetTiles,
                    cx = br.Center.X,
                    cy = br.Center.Y,
                    ax = br.EntryA.X,
                    ay = br.EntryA.Y,
                    bx = br.EntryB.X,
                    by = br.EntryB.Y,
                    rotationDeg = MathF.Round(br.RotationDegrees, 2),
                    widthTiles = br.WidthTiles > 0 ? br.WidthTiles : (br.IsHorizontal ? (br.MaxTileY - br.MinTileY + 1) : (br.MaxTileX - br.MinTileX + 1)),
                    overrideId = br.OverrideId ?? string.Empty,
                    origX = br.OrigCenterX != 0f || br.OrigCenterY != 0f ? br.OrigCenterX : br.Center.X,
                    origY = br.OrigCenterX != 0f || br.OrigCenterY != 0f ? br.OrigCenterY : br.Center.Y
                });
            }

            var exclusions = new List<object>();
            for (var i = 0; i < req.Config.RiverExclusionZones.Count; i++)
            {
                var ez = req.Config.RiverExclusionZones[i];
                exclusions.Add(new
                {
                    name = ez.Name ?? string.Empty,
                    minX = MathF.Min(ez.MinX, ez.MaxX),
                    minY = MathF.Min(ez.MinY, ez.MaxY),
                    maxX = MathF.Max(ez.MinX, ez.MaxX),
                    maxY = MathF.Max(ez.MinY, ez.MaxY),
                    isEllipse = string.Equals(ez.Shape, "Ellipse", StringComparison.OrdinalIgnoreCase),
                    rotationDeg = LookupZoneRotation(req.ZoneRotations, ez.Id, ez.Name, "excl", i),
                    kind = "manual",
                    index = i
                });
            }
            // Add auto-padding outlines around static zones (skip first N which are config.RiverExclusionZones).
            for (var i = req.Config.RiverExclusionZones.Count; i < gen.RiverExclusionZoneShapes.Count; i++)
            {
                var ex = gen.RiverExclusionZoneShapes[i];
                exclusions.Add(new
                {
                    name = ex.Name,
                    minX = ex.Bounds.Left,
                    minY = ex.Bounds.Bottom,
                    maxX = ex.Bounds.Right,
                    maxY = ex.Bounds.Top,
                    isEllipse = ex.IsEllipse,
                    rotationDeg = MathF.Round(ex.RotationDegrees, 2),
                    kind = "padding",
                    index = -1
                });
            }

            var statics = new List<object>();
            for (var i = 0; i < req.Config.StaticZones.Count; i++)
            {
                var sz = req.Config.StaticZones[i];
                var key = !string.IsNullOrWhiteSpace(sz.Id)
                    ? sz.Id.Trim()
                    : (!string.IsNullOrWhiteSpace(sz.Name) ? $"zone:{sz.Name.Trim()}" : $"zone:{i}");
                statics.Add(new
                {
                    key,
                    name = sz.Name ?? string.Empty,
                    minX = MathF.Min(sz.MinX, sz.MaxX),
                    minY = MathF.Min(sz.MinY, sz.MaxY),
                    maxX = MathF.Max(sz.MinX, sz.MaxX),
                    maxY = MathF.Max(sz.MinY, sz.MaxY),
                    isEllipse = string.Equals(sz.Shape, "Ellipse", StringComparison.OrdinalIgnoreCase),
                    rotationDeg = LookupZoneRotation(req.ZoneRotations, sz.Id, sz.Name, "zone", i),
                    registerHub = sz.RegisterHub,
                    source = "config",
                    index = i
                });
            }
            foreach (var sb in staticBoxes)
            {
                statics.Add(new
                {
                    key = "",
                    name = sb.Name,
                    minX = sb.Bounds.Left,
                    minY = sb.Bounds.Bottom,
                    maxX = sb.Bounds.Right,
                    maxY = sb.Bounds.Top,
                    isEllipse = sb.IsEllipse,
                    registerHub = false,
                    source = "runtime",
                    index = -1
                });
            }

            var roadTargets = req.Config.RoadTargetPoints.Select((rt, i) => new
            {
                key = !string.IsNullOrWhiteSpace(rt.Id)
                    ? rt.Id.Trim()
                    : (!string.IsNullOrWhiteSpace(rt.Name) ? $"rt:{rt.Name.Trim()}" : $"rt:{i}"),
                name = rt.Name ?? string.Empty,
                x = rt.X,
                y = rt.Y,
                index = i
            }).ToList();
            var roadEdges = gen.RoadEdges.Select(e => new
            {
                fromKey = e.FromKey,
                toKey = e.ToKey,
                ax = e.A.X,
                ay = e.A.Y,
                bx = e.B.X,
                by = e.B.Y,
                manual = e.IsManual
            }).ToList();
            var bridgePoints = req.Config.BridgePoints.Select((bp, i) => new { name = bp.Name ?? string.Empty, x = bp.X, y = bp.Y, kind = bp.Kind ?? "Auto", index = i }).ToList();
            var coverageZones = gen.CoveragePlacements.Select((cp, i) => new
            {
                id = cp.Zone.Id ?? string.Empty,
                name = cp.Zone.Name ?? string.Empty,
                prototypeId = cp.Zone.PrototypeId ?? string.Empty,
                radius = cp.Zone.Radius,
                overlapFactor = cp.Zone.OverlapFactor,
                isEllipse = cp.Zone.Shape == MedievalZoneShape.Ellipse,
                minX = cp.Zone.MinX,
                minY = cp.Zone.MinY,
                maxX = cp.Zone.MaxX,
                maxY = cp.Zone.MaxY,
                rotationDeg = LookupZoneRotation(req.ZoneRotations, cp.Zone.Id, cp.Zone.Name, "cov", i),
                avoidWater = cp.Zone.AvoidWater,
                index = i,
                emitters = cp.Points.Select(p => new[] { p.X + 0.5f, p.Y + 0.5f }).ToList()
            }).ToList();
            var ambientLayers = gen.AmbientPlacements.Select((ap, i) => new
            {
                id = ap.Layer.Id ?? string.Empty,
                name = ap.Layer.Name ?? string.Empty,
                prototypeId = ap.Layer.PrototypeId ?? string.Empty,
                radius = ap.Layer.Radius,
                overlapFactor = ap.Layer.OverlapFactor,
                threshold = ap.Layer.Threshold,
                colorHex = string.IsNullOrWhiteSpace(ap.Layer.ColorHex) ? "#5be39d" : ap.Layer.ColorHex,
                enabled = ap.Layer.Enabled,
                avoidWater = ap.Layer.AvoidWater,
                exclusiveGroup = ap.Layer.ExclusiveGroup ?? string.Empty,
                priority = ap.Layer.Priority,
                index = i,
                emitters = ap.ActivePoints.Select(p => new[] { p.X, p.Y }).ToList(),
                suppressed = ap.SuppressedPoints.Select(p => new[] { p.X, p.Y }).ToList(),
                disabled = ap.DisabledPoints.Select(p => new[] { p.X, p.Y }).ToList()
            }).ToList();
            var spawnCurves = gen.SpawnCurvePlacements.Select((sc, i) => new
            {
                id = sc.Curve.Id ?? string.Empty,
                name = sc.Curve.Name ?? string.Empty,
                kind = sc.Curve.Kind ?? "Spawn",
                enabled = sc.Curve.Enabled,
                index = i,
                points = sc.Points.Select(p => new object[] { p.Tile.X, p.Tile.Y, p.Proto }).ToList()
            }).ToList();

            return new
            {
                unchanged = false,
                genVersion = version,
                genMs = Math.Round(genMs, 1),
                islandRadius = gen.IslandRadius,
                maxOuterWaterBand = gen.MaxOuterWaterBand,
                riverCount = gen.ProceduralRiverCountActive,
                capturedTributaries = gen.CapturedTributaryCount,
                bridgeCount = gen.BridgeCount,
                rivers,
                roads,
                roadEdges,
                bridges,
                exclusions,
                statics,
                roadTargets,
                bridgePoints,
                coverageZones,
                ambientLayers,
                spawnCurves
            };
        }
    }

    public List<FeaturePointDto> GetFeatures(string token)
    {
        lock (_lock)
        {
            if (!string.IsNullOrEmpty(token) && string.Equals(token, _lastFeatureToken, StringComparison.Ordinal))
                return _lastFeatures;
            return new List<FeaturePointDto>();
        }
    }

    public object InspectTile(InspectRequestDto req)
    {
        lock (_lock)
        {
            var (gen, version, _, staticBoxes) = GetOrBuildGenerator(
                req.Config, req.Biomes, req.Seed, req.StaticBoxes, req.RiverAnchors, req.PoiPresets,
                req.CustomBiomeSlots, req.BridgeOverrides, req.ZoneRotations, req.RoadTypes);

            var chunkX = FloorDiv(req.TileX, 16);
            var chunkY = FloorDiv(req.TileY, 16);
            var origin = new Vector2i(chunkX * 16, chunkY * 16);
            var lx = req.TileX - origin.X;
            var ly = req.TileY - origin.Y;

            var plan = gen.GenerateRegionPlan(origin, 16, 16);
            var sample = plan.Samples[ly * 16 + lx];

            var tileFeatures = new List<object>();
            foreach (var f in plan.Features)
            {
                if (f.LocalTile.X == lx && f.LocalTile.Y == ly)
                {
                    tileFeatures.Add(new
                    {
                        prototype = f.PrototypeId,
                        kind = ClassifyFeature(f.PrototypeId),
                        rotationDeg = Math.Round(f.Rotation.Degrees, 1),
                        blocksSpawn = f.BlocksSpawn,
                        anchor = f.Anchor
                    });
                }
            }

            var samplePt = new Vector2(req.TileX + 0.5f, req.TileY + 0.5f);
            var inStatic = gen.StaticChunkZones.Any(z => z.Contains(samplePt));
            var inExclusion = gen.RiverExclusionZoneShapes.Any(z => z.Contains(samplePt));
            var bridgeHit = gen.Bridges.FirstOrDefault(b => b.ContainsTile(req.TileX, req.TileY));
            var onBridge = sample.IsBridge || (bridgeHit.QueryBounds.Width > 0 && bridgeHit.ContainsTile(req.TileX, req.TileY));

            return new
            {
                genVersion = version,
                tileX = req.TileX,
                tileY = req.TileY,
                chunkX,
                chunkY,
                localX = lx,
                localY = ly,
                dominantBiome = plan.DominantBiome.ToString(),
                biome = sample.Biome.ToString(),
                temperatureBand = sample.TemperatureBand.ToString(),
                tileId = sample.TileId,
                waterEntity = sample.WaterEntityProto,
                isWater = sample.IsWater,
                isRiver = sample.IsRiver,
                isRoad = sample.IsRoad,
                isBridge = onBridge,
                bridgeKind = onBridge ? sample.BridgeKind.ToString() : null,
                bridgeArch = onBridge ? Math.Round(bridgeHit.ArchOffsetTiles, 2) : 0,
                continentalness = Math.Round(sample.Continentalness, 4),
                elevation = Math.Round(sample.Elevation, 4),
                temperature = Math.Round(sample.Temperature, 4),
                humidity = Math.Round(sample.Humidity, 4),
                riverNoise = Math.Round(sample.RiverNoise, 4),
                coastDistance = Math.Round(sample.CoastDistance, 2),
                distFromOrigin = Math.Round(MathF.Sqrt(req.TileX * req.TileX + req.TileY * req.TileY), 1),
                inStaticBounds = inStatic,
                inRiverExclusion = inExclusion,
                features = tileFeatures
            };
        }
    }

    public MapLayerMetaDto CaptureLayerFromProcedural(
        string layer,
        int size,
        WorldGenConfigDto config,
        List<BiomeDto> biomes,
        int seed,
        List<StaticBoxInputDto>? staticBoxes = null,
        List<RiverAnchorInputDto>? riverAnchors = null,
        List<PoiPresetDto>? poiPresets = null)
    {
        size = Math.Clamp(size, 64, MapLayerStore.MaxDimension);
        var norm = (layer ?? string.Empty).Trim().ToLowerInvariant();
        var cfgProto = YamlWorldStore.ToConfigPrototype(config);
        var biomeMap = YamlWorldStore.ToBiomePrototypeMap(config, biomes);
        // Sample purely from procedural generator (ignore the target layer itself so user can refine it!).
        var maps = _mapStore.BuildSnapshot(
            includeMask: norm != "continent",
            includeHeight: norm != "height",
            includeBiome: norm != "biome",
            includeRiver: norm != "river",
            includeRoad: norm != "road");
        var gen = new MedievalWorldGenerator(cfgProto, seed, Vector2.Zero, biomeMap, imageMaps: maps);
        ApplyWorldExtras(gen, cfgProto, config, staticBoxes, riverAnchors, poiPresets);
        var maxLandR = MathF.Max(12f, gen.IslandRadius - gen.MaxOuterWaterBand - 1f);

        var buf = new byte[size * size];
        if (norm == "river")
        {
            // Continuous anti-aliased SDF rasterization directly from RiverSegments prevents
            // diagonal gaps/diamond pinching even when rivers are thinner than one pixel!
            RasterizeRiverSegmentsSdf(buf, size, maxLandR, gen);
        }
        else if (norm == "road")
        {
            RasterizeRoadAndBridgesSdf(buf, size, maxLandR, gen);
        }
        else
        {
            var invSpan = 1f / Math.Max(1, size - 1);
            Parallel.For(0, size, py =>
            {
                var v = py * invSpan;
                var wy = (0.5f - v) * 2f * maxLandR;
                var ty = (int)MathF.Floor(wy);
                var row = py * size;
                for (var px = 0; px < size; px++)
                {
                    var u = px * invSpan;
                    var wx = (u - 0.5f) * 2f * maxLandR;
                    var tx = (int)MathF.Floor(wx);
                    var s = gen.SampleTile(new Vector2i(tx, ty));
                    if (norm == "continent")
                    {
                        float val;
                        if (s.Continentalness <= -1.1f)
                        {
                            val = 0f;
                        }
                        else
                        {
                            val = Math.Clamp((s.CoastDistance / 24f) * 0.5f + 0.5f, 0f, 1f);
                            if (s.Continentalness < 0f && val > 0.48f) val = 0.46f;
                            if (s.Continentalness >= 0f && val < 0.52f) val = 0.54f;
                        }
                        buf[row + px] = (byte)MathF.Round(val * 255f);
                    }
                    else if (norm == "height")
                    {
                        var h01 = Math.Clamp((s.Elevation / 1.15f) * 0.5f + 0.5f, 0f, 1f);
                        buf[row + px] = (byte)MathF.Round(h01 * 255f);
                    }
                    else
                    {
                        if (s.Biome is MedievalWorldGenBiome.DeepOcean or MedievalWorldGenBiome.Beach or MedievalWorldGenBiome.RockyBeach or MedievalWorldGenBiome.River)
                            buf[row + px] = MedievalWorldGenImageMaps.UnsetBiome;
                        else
                            buf[row + px] = (byte)s.Biome;
                    }
                }
            });
        }

        MapLayerMetaDto meta;
        if (norm == "biome")
            meta = _mapStore.SetRawBiomeLayer(buf, size, size);
        else
            meta = _mapStore.SetRawGrayLayer(norm, buf, size, size);

        InvalidateCache();
        return meta;
    }

    private static void RasterizeRiverSegmentsSdf(byte[] buf, int size, float maxLandR, MedievalWorldGenerator gen)
    {
        var segs = gen.RiverSegments;
        if (segs.Count == 0)
            return;

        var sdf = new float[size * size];
        Array.Fill(sdf, float.PositiveInfinity);

        var span = 2f * maxLandR;
        var worldToPx = (size - 1) / span;
        var pxToWorld = span / Math.Max(1, size - 1);
        // Ensure thin rivers stay >= 1.3 px wide so 45-degree diagonals never pinch apart after bilinear thresholding.
        var minEffHalf = pxToWorld * 0.68f;
        var aaHalf = MathF.Max(0.75f, pxToWorld * 0.50f);

        for (var si = 0; si < segs.Count; si++)
        {
            var seg = segs[si];
            var ab = seg.End - seg.Start;
            var lenSq = ab.LengthSquared();
            var effStart = MathF.Max(seg.StartHalfWidth, minEffHalf);
            var effEnd = MathF.Max(seg.EndHalfWidth, minEffHalf);
            var pad = MathF.Max(effStart, effEnd) + aaHalf * 2.2f;

            var minPxX = Math.Clamp((int)MathF.Floor(((MathF.Min(seg.Start.X, seg.End.X) - pad) / maxLandR * 0.5f + 0.5f) * (size - 1)), 0, size - 1);
            var maxPxX = Math.Clamp((int)MathF.Ceiling(((MathF.Max(seg.Start.X, seg.End.X) + pad) / maxLandR * 0.5f + 0.5f) * (size - 1)), 0, size - 1);
            var minPxY = Math.Clamp((int)MathF.Floor((0.5f - (MathF.Max(seg.Start.Y, seg.End.Y) + pad) / maxLandR * 0.5f) * (size - 1)), 0, size - 1);
            var maxPxY = Math.Clamp((int)MathF.Ceiling((0.5f - (MathF.Min(seg.Start.Y, seg.End.Y) - pad) / maxLandR * 0.5f) * (size - 1)), 0, size - 1);

            for (var py = minPxY; py <= maxPxY; py++)
            {
                var wy = (0.5f - (float)py / (size - 1)) * span;
                var row = py * size;
                for (var px = minPxX; px <= maxPxX; px++)
                {
                    var wx = ((float)px / (size - 1) - 0.5f) * span;
                    var p = new Vector2(wx, wy);
                    var t = lenSq <= 0.0001f ? 0f : Math.Clamp(Vector2.Dot(p - seg.Start, ab) / lenSq, 0f, 1f);
                    var proj = seg.Start + ab * t;
                    var half = effStart + (effEnd - effStart) * t;
                    var sd = Vector2.Distance(p, proj) - half;
                    var idx = row + px;
                    if (sd < sdf[idx])
                        sdf[idx] = sd;
                }
            }
        }

        var invAa = 1f / (aaHalf * 2f);
        Parallel.For(0, size, py =>
        {
            var wy = (0.5f - (float)py / (size - 1)) * span;
            var row = py * size;
            for (var px = 0; px < size; px++)
            {
                var sd = sdf[row + px];
                if (float.IsPositiveInfinity(sd))
                    continue;
                var val = Math.Clamp(0.5f - sd * invAa, 0f, 1f);
                if (val >= 0.45f)
                {
                    var wx = ((float)px / (size - 1) - 0.5f) * span;
                    var wp = new Vector2(wx, wy);
                    // Prevent low-res AA skirt from bleeding across static/exclusion borders unless it's an authored river tile.
                    if (gen.IsInsideStaticOrExclusionZone(wp) && !gen.IsRiverChannelAtWorldPos(wp))
                        val = Math.Min(val, 0.40f);
                }
                buf[row + px] = (byte)MathF.Round(val * 255f);
            }
        });
        _ = worldToPx;
    }

    private static void RasterizeRoadAndBridgesSdf(byte[] buf, int size, float maxLandR, MedievalWorldGenerator gen)
    {
        var segs = gen.RoadSegments;
        var bridges = gen.Bridges;
        if (segs.Count == 0 && bridges.Count == 0)
            return;

        var sdf = new float[size * size];
        Array.Fill(sdf, float.PositiveInfinity);

        var span = 2f * maxLandR;
        var pxToWorld = span / Math.Max(1, size - 1);
        var minEffHalf = pxToWorld * 0.65f;
        var aaHalf = MathF.Max(0.75f, pxToWorld * 0.48f);
        var roadHalf = MathF.Max(gen.Config.RoadWidth * 0.5f, minEffHalf);

        for (var si = 0; si < segs.Count; si++)
        {
            var seg = segs[si];
            var ab = seg.End - seg.Start;
            var lenSq = ab.LengthSquared();
            var pad = roadHalf + aaHalf * 2.2f;

            var minPxX = Math.Clamp((int)MathF.Floor(((MathF.Min(seg.Start.X, seg.End.X) - pad) / maxLandR * 0.5f + 0.5f) * (size - 1)), 0, size - 1);
            var maxPxX = Math.Clamp((int)MathF.Ceiling(((MathF.Max(seg.Start.X, seg.End.X) + pad) / maxLandR * 0.5f + 0.5f) * (size - 1)), 0, size - 1);
            var minPxY = Math.Clamp((int)MathF.Floor((0.5f - (MathF.Max(seg.Start.Y, seg.End.Y) + pad) / maxLandR * 0.5f) * (size - 1)), 0, size - 1);
            var maxPxY = Math.Clamp((int)MathF.Ceiling((0.5f - (MathF.Min(seg.Start.Y, seg.End.Y) - pad) / maxLandR * 0.5f) * (size - 1)), 0, size - 1);

            for (var py = minPxY; py <= maxPxY; py++)
            {
                var wy = (0.5f - (float)py / (size - 1)) * span;
                var row = py * size;
                for (var px = minPxX; px <= maxPxX; px++)
                {
                    var wx = ((float)px / (size - 1) - 0.5f) * span;
                    var p = new Vector2(wx, wy);
                    var t = lenSq <= 0.0001f ? 0f : Math.Clamp(Vector2.Dot(p - seg.Start, ab) / lenSq, 0f, 1f);
                    var proj = seg.Start + ab * t;
                    var sd = Vector2.Distance(p, proj) - roadHalf;
                    var idx = row + px;
                    if (sd < sdf[idx])
                        sdf[idx] = sd;
                }
            }
        }

        var bridgeHalf = MathF.Max(gen.Config.BridgeWidth * 0.5f, minEffHalf);
        for (var bi = 0; bi < bridges.Count; bi++)
        {
            var br = bridges[bi];
            var ab = br.EntryB - br.EntryA;
            var lenSq = ab.LengthSquared();
            var pad = bridgeHalf + aaHalf * 2.2f;
            var minPxX = Math.Clamp((int)MathF.Floor(((MathF.Min(br.EntryA.X, br.EntryB.X) - pad) / maxLandR * 0.5f + 0.5f) * (size - 1)), 0, size - 1);
            var maxPxX = Math.Clamp((int)MathF.Ceiling(((MathF.Max(br.EntryA.X, br.EntryB.X) + pad) / maxLandR * 0.5f + 0.5f) * (size - 1)), 0, size - 1);
            var minPxY = Math.Clamp((int)MathF.Floor((0.5f - (MathF.Max(br.EntryA.Y, br.EntryB.Y) + pad) / maxLandR * 0.5f) * (size - 1)), 0, size - 1);
            var maxPxY = Math.Clamp((int)MathF.Ceiling((0.5f - (MathF.Min(br.EntryA.Y, br.EntryB.Y) - pad) / maxLandR * 0.5f) * (size - 1)), 0, size - 1);

            for (var py = minPxY; py <= maxPxY; py++)
            {
                var wy = (0.5f - (float)py / (size - 1)) * span;
                var row = py * size;
                for (var px = minPxX; px <= maxPxX; px++)
                {
                    var wx = ((float)px / (size - 1) - 0.5f) * span;
                    var p = new Vector2(wx, wy);
                    var t = lenSq <= 0.0001f ? 0f : Math.Clamp(Vector2.Dot(p - br.EntryA, ab) / lenSq, 0f, 1f);
                    var proj = br.EntryA + ab * t;
                    var sd = Vector2.Distance(p, proj) - bridgeHalf;
                    var idx = row + px;
                    if (sd < sdf[idx])
                        sdf[idx] = sd;
                }
            }
        }

        var invAa = 1f / (aaHalf * 2f);
        Parallel.For(0, size * size, idx =>
        {
            var sd = sdf[idx];
            if (float.IsPositiveInfinity(sd))
                return;
            buf[idx] = (byte)MathF.Round(Math.Clamp(0.5f - sd * invAa, 0f, 1f) * 255f);
        });
    }

    private static int FloorDiv(int a, int b) => (int)Math.Floor((double)a / b);

    private static string ClassifyFeature(string proto)
    {
        if (proto.Contains("Railing", StringComparison.OrdinalIgnoreCase)) return "railing";
        if (proto.Contains("Cactus", StringComparison.OrdinalIgnoreCase)) return "cactus";
        if (proto.Contains("Tree", StringComparison.OrdinalIgnoreCase) || proto.Contains("MushroomTree", StringComparison.OrdinalIgnoreCase)) return "tree";
        if (proto.Contains("Rock", StringComparison.OrdinalIgnoreCase)) return "rock";
        if (proto.Contains("Bush", StringComparison.OrdinalIgnoreCase)) return "bush";
        if (proto.Contains("WaterFake", StringComparison.OrdinalIgnoreCase)) return "waterfake";
        return "other";
    }

    #region Palettes

    public static readonly Dictionary<string, string> DefaultTileColors = new(StringComparer.Ordinal)
    {
        ["Space"] = "#0a0e16",
        ["InvisibleFloorSpace"] = "#7a9aae",
        ["FloorSnow"] = "#e8f0f8",
        ["FloorIce"] = "#9ecee8",
        ["FloorPlanetGrass"] = "#608a42",
        ["MedievalFloorPlanetGrass1"] = "#6a9448",
        ["MedievalFloorPlanetGrass2"] = "#447036",
        ["FloorGrassDark"] = "#3a5234",
        ["FloorPlanetGrassAutumn"] = "#987634",
        ["MedievalFloorPlanetGrass1Autumn"] = "#a6823c",
        ["FloorPlanetDirt"] = "#74583a",
        ["FloorDirt"] = "#5e442c",
        ["MedievalFloorStone1"] = "#808288",
        ["MedievalFloorStone2"] = "#686a72",
        ["MedievalFloorSandStone1"] = "#b28054",
        ["FloorDesert"] = "#d6ba7e",
        ["FloorDesert2"] = "#e2c68a",
        ["FloorDesert3"] = "#caae72",
        ["FloorSandDesert"] = "#d0b270",
        ["FloorCave"] = "#6a6664",
        ["FloorWoodLarge"] = "#7e4e2a"
    };

    private static bool TryParseHexRgb(string? hex, out (byte R, byte G, byte B) rgb)
    {
        rgb = default;
        if (string.IsNullOrWhiteSpace(hex))
            return false;
        var h = hex.Trim().TrimStart('#');
        if (h.Length == 3)
            h = $"{h[0]}{h[0]}{h[1]}{h[1]}{h[2]}{h[2]}";
        if (h.Length != 6)
            return false;
        if (!byte.TryParse(h.AsSpan(0, 2), System.Globalization.NumberStyles.HexNumber, null, out var r) ||
            !byte.TryParse(h.AsSpan(2, 2), System.Globalization.NumberStyles.HexNumber, null, out var g) ||
            !byte.TryParse(h.AsSpan(4, 2), System.Globalization.NumberStyles.HexNumber, null, out var b))
            return false;
        rgb = (r, g, b);
        return true;
    }

    private static (byte R, byte G, byte B)?[] BuildBiomeColorLookup(
        WorldGenConfigDto config,
        List<BiomeDto> biomes,
        List<CustomBiomeSlotDto>? customSlots)
    {
        var lut = new (byte R, byte G, byte B)?[256];
        var byId = new Dictionary<string, BiomeDto>(StringComparer.Ordinal);
        foreach (var b in biomes)
        {
            if (!string.IsNullOrWhiteSpace(b.Id))
                byId[b.Id] = b;
        }

        if (customSlots != null)
        {
            foreach (var cs in customSlots)
            {
                if (cs.ByteId >= 16 && cs.ByteId < byte.MaxValue && TryParseHexRgb(cs.Hex, out var crgb))
                    lut[cs.ByteId] = crgb;
            }
        }

        foreach (var (enumName, protoId) in config.Biomes)
        {
            if (!YamlWorldStore.TryResolveBiomeEnum(enumName, customSlots, out var eb))
                continue;
            var bi = (int)eb;
            if ((uint)bi >= 256u)
                continue;
            if (byId.TryGetValue(protoId, out var dto) && TryParseHexRgb(dto.ColorHex, out var rgb))
                lut[bi] = rgb;
        }

        return lut;
    }

    private static Dictionary<string, (byte R, byte G, byte B)> BuildTileColorLookup(Dictionary<string, string>? overrides)
    {
        var map = new Dictionary<string, (byte R, byte G, byte B)>(DefaultTileColors.Count + (overrides?.Count ?? 0), StringComparer.Ordinal);
        foreach (var (k, v) in DefaultTileColors)
        {
            if (TryParseHexRgb(v, out var rgb))
                map[k] = rgb;
        }
        if (overrides != null)
        {
            foreach (var (k, v) in overrides)
            {
                if (!string.IsNullOrWhiteSpace(k) && TryParseHexRgb(v, out var rgb))
                    map[k.Trim()] = rgb;
            }
        }
        return map;
    }

    private static Dictionary<string, (byte R, byte G, byte B)> BuildRoadColorLookup(
        List<RoadTypeDto>? roadTypes,
        Dictionary<string, string>? tileColors)
    {
        var map = new Dictionary<string, (byte R, byte G, byte B)>(StringComparer.Ordinal);
        if (roadTypes != null)
        {
            foreach (var rt in roadTypes)
            {
                if (rt == null || string.IsNullOrWhiteSpace(rt.Tile))
                    continue;
                if (YamlWorldStore.ParseHexColor(rt.ColorHex, out var r, out var g, out var b))
                {
                    map[rt.Tile.Trim()] = (r, g, b);
                    if (!string.IsNullOrWhiteSpace(rt.EdgeTile))
                    {
                        var et = rt.EdgeTile.Trim();
                        if (tileColors != null && tileColors.TryGetValue(et, out var etHex) && YamlWorldStore.ParseHexColor(etHex, out var er, out var eg, out var eb))
                            map[et] = (er, eg, eb);
                        else
                            map[et] = ((byte)Math.Clamp(r * 0.9f, 0, 255), (byte)Math.Clamp(g * 0.9f, 0, 255), (byte)Math.Clamp(b * 0.9f, 0, 255));
                    }
                }
            }
        }
        return map;
    }

    private static (byte R, byte G, byte B) ParseRoadDefaultRgb(
        string? roadColorHex,
        string? roadTile,
        Dictionary<string, (byte R, byte G, byte B)> tileColorLut)
    {
        if (YamlWorldStore.ParseHexColor(roadColorHex, out var r, out var g, out var b))
            return (r, g, b);
        if (!string.IsNullOrWhiteSpace(roadTile) && tileColorLut.TryGetValue(roadTile.Trim(), out var trgb))
            return trgb;
        return (116, 86, 58);
    }

    private static (byte R, byte G, byte B) SampleToRgb(
        in MedievalWorldGenTerrainSample s,
        string mode,
        float islandRadius,
        int maxOuterWaterBand,
        (byte R, byte G, byte B)?[] biomeColorLut,
        Dictionary<string, (byte R, byte G, byte B)> tileColorLut,
        Dictionary<string, (byte R, byte G, byte B)>? roadColorLut = null,
        (byte R, byte G, byte B)? defaultRoadRgb = null)
    {
        switch (mode)
        {
            case "tiles":
                return TileSampleColor(in s, tileColorLut);

            case "temperature":
            {
                if (s.Biome == MedievalWorldGenBiome.DeepOcean && string.Equals(s.TileId, "Space", StringComparison.Ordinal))
                    return (10, 15, 24);
                var c = s.TemperatureBand switch
                {
                    MedievalTemperatureBand.VeryCold => (120, 200, 255),
                    MedievalTemperatureBand.Cold => (68, 160, 198),
                    MedievalTemperatureBand.Normal => (92, 184, 96),
                    MedievalTemperatureBand.Warm => (232, 174, 72),
                    _ => (218, 88, 62)
                };
                if (s.IsWater) return ((byte)(c.Item1 * 0.45f), (byte)(c.Item2 * 0.45f), (byte)(c.Item3 * 0.45f));
                return ((byte)c.Item1, (byte)c.Item2, (byte)c.Item3);
            }

            case "elevation":
            {
                if (s.Biome == MedievalWorldGenBiome.DeepOcean && string.Equals(s.TileId, "Space", StringComparison.Ordinal))
                    return (9, 14, 24);
                if (s.IsWater)
                    return (22, 68, 110);
                var t = Math.Clamp((s.Elevation + 0.5f) / 1.4f, 0f, 1f);
                if (t < 0.35f) return LerpRgb((42, 92, 56), (92, 152, 76), t / 0.35f);
                if (t < 0.65f) return LerpRgb((92, 152, 76), (186, 154, 92), (t - 0.35f) / 0.30f);
                if (t < 0.85f) return LerpRgb((186, 154, 92), (138, 134, 132), (t - 0.65f) / 0.20f);
                return LerpRgb((138, 134, 132), (242, 245, 248), (t - 0.85f) / 0.15f);
            }

            case "humidity":
            {
                if (s.Biome == MedievalWorldGenBiome.DeepOcean && string.Equals(s.TileId, "Space", StringComparison.Ordinal))
                    return (10, 15, 24);
                var t = Math.Clamp((s.Humidity + 1f) * 0.5f, 0f, 1f);
                if (t < 0.5f) return LerpRgb((208, 162, 96), (112, 178, 118), t * 2f);
                return LerpRgb((112, 178, 118), (44, 116, 188), (t - 0.5f) * 2f);
            }

            case "continentalness":
            {
                var t = Math.Clamp((s.Continentalness + 1f) * 0.5f, 0f, 1f);
                if (t < 0.42f) return LerpRgb((10, 18, 36), (32, 98, 148), t / 0.42f);
                if (t < 0.55f) return LerpRgb((32, 98, 148), (218, 200, 138), (t - 0.42f) / 0.13f);
                return LerpRgb((92, 158, 86), (206, 184, 112), (t - 0.55f) / 0.45f);
            }

            case "coastdist":
            {
                var d = s.CoastDistance;
                if (d < -maxOuterWaterBand - 2f) return (10, 15, 24);
                if (d < 0f)
                {
                    var t = Math.Clamp((d + maxOuterWaterBand + 2f) / (maxOuterWaterBand + 2f), 0f, 1f);
                    return LerpRgb((22, 62, 112), (82, 212, 232), t);
                }
                if (d < 12f)
                    return LerpRgb((244, 214, 112), (108, 198, 112), d / 12f);
                var inland = Math.Clamp((d - 12f) / MathF.Max(24f, islandRadius * 0.45f), 0f, 1f);
                return LerpRgb((108, 198, 112), (42, 88, 62), inland);
            }

            default: // "biomes"
                return BiomeSampleColor(in s, biomeColorLut, roadColorLut, defaultRoadRgb, tileColorLut);
        }
    }

    private static (byte R, byte G, byte B) BiomeSampleColor(
        in MedievalWorldGenTerrainSample s,
        (byte R, byte G, byte B)?[] biomeColorLut,
        Dictionary<string, (byte R, byte G, byte B)>? roadColorLut = null,
        (byte R, byte G, byte B)? defaultRoadRgb = null,
        Dictionary<string, (byte R, byte G, byte B)>? tileColorLut = null)
    {
        if (s.IsBridge)
            return s.BridgeKind == MedievalBridgeKind.Stone ? ((byte)154, (byte)156, (byte)162) : ((byte)146, (byte)96, (byte)54);

        if (s.IsRoad)
        {
            if (roadColorLut != null && roadColorLut.TryGetValue(s.TileId, out var rrgb))
                return rrgb;
            if (tileColorLut != null && tileColorLut.TryGetValue(s.TileId, out var trgb) && !string.Equals(s.TileId, "FloorDirt", StringComparison.Ordinal))
                return trgb;
            return defaultRoadRgb ?? ((byte)116, (byte)86, (byte)58);
        }

        if (s.WaterEntityProto != null)
        {
            if (string.Equals(s.WaterEntityProto, "MedievalWaterDeepDarkEntity", StringComparison.Ordinal))
                return (24, 86, 128);
            if (string.Equals(s.WaterEntityProto, "FloorWaterEntity", StringComparison.Ordinal))
                return (68, 168, 202);
        }
        else if (string.Equals(s.TileId, "InvisibleFloorSpace", StringComparison.Ordinal))
        {
            return (108, 146, 168);
        }

        var bi = (int)s.Biome;
        var c = (uint)bi < 256u && biomeColorLut[bi] is { } custom
            ? ((int)custom.R, (int)custom.G, (int)custom.B)
            : s.Biome switch
            {
                MedievalWorldGenBiome.DeepOcean => (11, 18, 29),
                MedievalWorldGenBiome.Beach => (224, 202, 142),
                MedievalWorldGenBiome.RockyBeach => (124, 122, 126),
                MedievalWorldGenBiome.River => (58, 152, 192),
                MedievalWorldGenBiome.Swamp => (66, 88, 62),
                MedievalWorldGenBiome.Plains => (108, 156, 78),
                MedievalWorldGenBiome.Forest => (54, 108, 56),
                MedievalWorldGenBiome.Taiga => (154, 118, 56),
                MedievalWorldGenBiome.Hills => (126, 104, 72),
                MedievalWorldGenBiome.Mountain => (134, 136, 142),
                MedievalWorldGenBiome.Snow => (224, 236, 246),
                MedievalWorldGenBiome.Tundra => (156, 182, 174),
                MedievalWorldGenBiome.Savanna => (182, 166, 78),
                MedievalWorldGenBiome.Desert => (218, 188, 118),
                MedievalWorldGenBiome.Badlands => (176, 114, 72),
                _ => (180, 72, 180)
            };

        // Subtle topographic shade so elevation pops visually.
        var shade = 1f + Math.Clamp(s.Elevation * 0.16f, -0.14f, 0.14f);
        return (
            (byte)Math.Clamp(c.Item1 * shade, 0f, 255f),
            (byte)Math.Clamp(c.Item2 * shade, 0f, 255f),
            (byte)Math.Clamp(c.Item3 * shade, 0f, 255f));
    }

    private static (byte R, byte G, byte B) TileSampleColor(
        in MedievalWorldGenTerrainSample s,
        Dictionary<string, (byte R, byte G, byte B)> tileColorLut)
    {
        var baseColor = tileColorLut.TryGetValue(s.TileId, out var rgb)
            ? ((int)rgb.R, (int)rgb.G, (int)rgb.B)
            : (156, 156, 156);

        if (s.WaterEntityProto != null)
        {
            var (wr, wg, wb, alpha) = s.WaterEntityProto switch
            {
                "MedievalWaterDeepDarkEntity" => (18, 78, 122, 0.78f),
                "FloorWaterEntity" => (52, 162, 196, 0.65f),
                _ => (42, 118, 158, 0.55f)
            };
            return (
                (byte)Math.Clamp(baseColor.Item1 * (1f - alpha) + wr * alpha, 0f, 255f),
                (byte)Math.Clamp(baseColor.Item2 * (1f - alpha) + wg * alpha, 0f, 255f),
                (byte)Math.Clamp(baseColor.Item3 * (1f - alpha) + wb * alpha, 0f, 255f));
        }

        return ((byte)baseColor.Item1, (byte)baseColor.Item2, (byte)baseColor.Item3);
    }

    private static (byte R, byte G, byte B) LerpRgb((int R, int G, int B) a, (int R, int G, int B) b, float t)
    {
        t = Math.Clamp(t, 0f, 1f);
        return (
            (byte)(a.R + (b.R - a.R) * t),
            (byte)(a.G + (b.G - a.G) * t),
            (byte)(a.B + (b.B - a.B) * t));
    }

    #endregion
}
