using System.Globalization;
using System.Numerics;
using System.Reflection;
using Content.Shared.Imperial.Medieval.WorldGen;
using YamlDotNet.RepresentationModel;

namespace SPWorldGen;

public sealed class BiomeFeatureDto
{
    public string Id { get; set; } = string.Empty;
    public List<string> Prototypes { get; set; } = new();
    public float Chance { get; set; } = 0.05f;
    public int CellSize { get; set; } = 3;
    public bool BlocksSpawn { get; set; } = true;
    public bool RandomRotation { get; set; } = true;
    public int Salt { get; set; } = 1;
}

public sealed class BeachLayersDto
{
    public string ShallowRiverTile { get; set; } = "FloorDesert";
    public string? ShallowRiverEntity { get; set; } = "FloorWaterEntity";
    public string DeepWaterTile { get; set; } = "InvisibleFloorSpace";
    public string? DeepWaterEntity { get; set; } = "MedievalWaterDeepDarkEntity";
    public string ShallowsWaterTile { get; set; } = "InvisibleFloorSpace";
    public string? ShallowsWaterEntity { get; set; } = "MedievalWaterDeepDarkEntity";
    public string ShallowsEmptyTile { get; set; } = "InvisibleFloorSpace";
    public string? ShallowsEmptyEntity { get; set; }
}

public sealed class BiomeTileVariantDto
{
    public string Tile { get; set; } = "FloorPlanetGrass";
    public float Chance { get; set; } = 0.25f;
}

public sealed class BiomeDto
{
    public string Id { get; set; } = string.Empty;
    public string? DisplayName { get; set; }
    public string? ColorHex { get; set; }
    public string Tile { get; set; } = "FloorPlanetGrass";
    public string? VariantTile { get; set; }
    public float VariantChance { get; set; } = 0.35f;
    public List<BiomeTileVariantDto> TileVariants { get; set; } = new();
    public string? WaterEntity { get; set; }
    public string? DeepWaterTile { get; set; }
    public string? DeepWaterEntity { get; set; }
    public bool IsWater { get; set; }
    public string TemperatureBand { get; set; } = "Normal";
    public BeachLayersDto? BeachLayers { get; set; }
    public List<BiomeFeatureDto> Features { get; set; } = new();
}

public sealed class PoiPresetDto
{
    public string Id { get; set; } = string.Empty;
    public string MapPath { get; set; } = "/Maps/Imperial/Medieval/Structures/example.yml";
    public bool MarkAsStatic { get; set; } = true;
    public bool RegisterAsRoadHub { get; set; } = true;
    public List<Vec2Dto> RoadGateOffsets { get; set; } = new();
    public float RiverExclusionPadding { get; set; } = 12f;
    public List<string> AllowedBiomes { get; set; } = new();
    public bool AllowWater { get; set; }
    public bool AllowRandomRotation { get; set; } = true;
    public float MinSpacing { get; set; } = 48f;
    public float FootprintRadius { get; set; } = 16f;
}

public sealed class Vec2Dto
{
    public float X { get; set; }
    public float Y { get; set; }

    public Vec2Dto() { }
    public Vec2Dto(float x, float y) { X = x; Y = y; }
}

public sealed class FixedPoiDto
{
    public string Preset { get; set; } = string.Empty;
    public float X { get; set; }
    public float Y { get; set; }
    public float RotationDegrees { get; set; }
}

public sealed class WorldZoneDto
{
    public string Id { get; set; } = string.Empty;
    public string Name { get; set; } = string.Empty;
    public string Shape { get; set; } = "Rect"; // "Rect" | "Ellipse"
    public float MinX { get; set; }
    public float MinY { get; set; }
    public float MaxX { get; set; }
    public float MaxY { get; set; }
    public bool RegisterHub { get; set; } = true;
}

public sealed class RoadTargetDto
{
    public string Id { get; set; } = string.Empty;
    public string Name { get; set; } = string.Empty;
    public float X { get; set; }
    public float Y { get; set; }
}

public sealed class RoadLinkDto
{
    public string From { get; set; } = string.Empty;
    public string To { get; set; } = string.Empty;
}

public sealed class BridgePointDto
{
    public string Name { get; set; } = string.Empty;
    public float X { get; set; }
    public float Y { get; set; }
    public string Kind { get; set; } = "Auto"; // "Auto" | "Wood" | "Stone"
}

public sealed class CoverageZoneDto
{
    public string Id { get; set; } = string.Empty;
    public string Name { get; set; } = string.Empty;
    public string PrototypeId { get; set; } = string.Empty;
    public float Radius { get; set; } = 16f;
    public float OverlapFactor { get; set; } = 0.92f;
    public string Shape { get; set; } = "Rect";
    public float MinX { get; set; }
    public float MinY { get; set; }
    public float MaxX { get; set; }
    public float MaxY { get; set; }
    public bool AvoidWater { get; set; }
}

public sealed class TileCoordDto
{
    public int X { get; set; }
    public int Y { get; set; }
}

public sealed class AmbientLayerDto
{
    public string Id { get; set; } = string.Empty;
    public string Name { get; set; } = string.Empty;
    public string PrototypeId { get; set; } = string.Empty;
    public float Radius { get; set; } = 16f;
    public float OverlapFactor { get; set; } = 0.92f;
    public string? MaskPath { get; set; }
    public float Threshold { get; set; } = 0.5f;
    public string ColorHex { get; set; } = "#5be39d";
    public bool Enabled { get; set; } = true;
    public bool AvoidWater { get; set; }
    public string ExclusiveGroup { get; set; } = string.Empty;
    public int Priority { get; set; }
    public List<TileCoordDto> DisabledEmitters { get; set; } = new();
}

public sealed class CurveNodeDto
{
    public float X { get; set; }
    public float Y { get; set; }
    public float InDx { get; set; }
    public float InDy { get; set; }
    public float OutDx { get; set; }
    public float OutDy { get; set; }
    public bool Smooth { get; set; } = true;
}

public sealed class SpawnCurveVariantDto
{
    public string PrototypeId { get; set; } = string.Empty;
    public float Weight { get; set; } = 1f;
}

public sealed class SpawnCurveDto
{
    public string Id { get; set; } = string.Empty;
    public string Name { get; set; } = string.Empty;
    public string Kind { get; set; } = "Spawn"; // "Spawn" | "LocationLine"
    public string PrototypeId { get; set; } = string.Empty;
    public List<SpawnCurveVariantDto> Variants { get; set; } = new();
    public float Spacing { get; set; } = 4f;
    public float SpacingJitter { get; set; }
    public float LateralOffset { get; set; }
    public float LateralSpread { get; set; }
    public bool Closed { get; set; }
    public bool AlignToTangent { get; set; }
    public float RotationOffsetDegrees { get; set; }
    public bool Enabled { get; set; } = true;
    public bool AvoidWater { get; set; }
    public bool BlocksSpawn { get; set; }
    public string ColorHex { get; set; } = "#ff9f43";
    public List<CurveNodeDto> Nodes { get; set; } = new();
}

public sealed class RandomPoiDto
{
    public string Preset { get; set; } = string.Empty;
    public int Count { get; set; } = 1;
    public float MinDistanceFromOrigin { get; set; }
    public float MaxDistanceFromOrigin { get; set; }
    public int MaxAttemptsPerPoi { get; set; } = 80;
}

public sealed class WorldGenConfigDto
{
    public string Id { get; set; } = "MedievalDefaultWorldGen";

    // Island shape & exact layered coastline
    public float IslandRadius { get; set; } = 768f;
    public float IslandCoastWidth { get; set; } = 120f;
    public float ContinentEllipticity { get; set; } = 0.12f;
    public float ContinentPeninsulaStrength { get; set; } = 0.14f;
    public float ContinentBayDepth { get; set; } = 0.10f;
    public float ContinentDetailAmplitude { get; set; } = 0.05f;
    public float IslandWarpAmplitude { get; set; } = 140f;
    public float IslandWarpFrequency { get; set; } = 0.0022f;
    public float CoastBandNoiseFrequency { get; set; } = 0.03f;

    public int BeachMinTiles { get; set; } = 3;
    public int BeachMaxTiles { get; set; } = 7;
    public int CoastSandWaterMinTiles { get; set; } = 2;
    public int CoastSandWaterMaxTiles { get; set; } = 3;
    public int CoastDeepSeabedTiles { get; set; } = 1;
    public int CoastShallowsWaterTiles { get; set; } = 2;
    public int CoastShallowsEmptyTiles { get; set; } = 1;

    public int RiverBeachMinTiles { get; set; } = 1;
    public int RiverBeachMaxTiles { get; set; } = 2;
    public int RiverShallowMinTiles { get; set; } = 2;
    public int RiverShallowMaxTiles { get; set; } = 3;

    // Biome region size & diffusion & noise
    public int BiomeMinSizeTiles { get; set; } = 48;
    public int BiomeMaxSizeTiles { get; set; } = 160;
    public float BiomeDiffusionRadiusTiles { get; set; } = 14f;
    public float BiomeDiffusionStrength { get; set; } = 0.85f;
    public float BiomeDiffusionNoiseFrequency { get; set; } = 0.18f;

    public float ContinentalFrequency { get; set; } = 0.0022f;
    public float ElevationFrequency { get; set; } = 0.0045f;
    public int ElevationOctaves { get; set; } = 4;
    public float TemperatureFrequency { get; set; } = 0.0011f;
    public float HumidityFrequency { get; set; } = 0.0018f;

    public float TempVeryColdMax { get; set; } = -0.58f;
    public float TempColdMax { get; set; } = -0.18f;
    public float TempNormalMax { get; set; } = 0.22f;
    public float TempWarmMax { get; set; } = 0.58f;

    public float HillsThreshold { get; set; } = 0.36f;
    public float MountainThreshold { get; set; } = 0.64f;

    // Water obstacles (rivers & painted lakes)
    public bool EnableRivers { get; set; } = true;
    public bool EnableAuthoredRivers { get; set; } = true;
    public bool EnableProceduralRiverCapture { get; set; } = true;
    public int ProceduralRiverCount { get; set; } = 3;
    public float RiverMinWidth { get; set; } = 6f;
    public float RiverMaxWidth { get; set; } = 14f;
    public float RiverMeanderStrength { get; set; } = 1.0f;
    public float RiverStaticChunkPadding { get; set; } = 3f;
    public float RiverFrequency { get; set; } = 0.0028f;
    public float RiverRidgeThreshold { get; set; } = 0.945f;

    // Roads & Bridges
    public bool EnableRoads { get; set; } = true;
    public bool EnableBridges { get; set; } = true;
    public bool BridgesOnlyOnRoadsOrMarkers { get; set; } = true;
    public float RoadWidth { get; set; } = 3.2f;
    public float BridgeWidth { get; set; } = 3.6f;
    public float RoadWarpAmplitude { get; set; } = 18f;
    public float RoadWarpFrequency { get; set; } = 0.015f;
    public bool GenerateDefaultRoadLoop { get; set; } = true;
    public string RoadTile { get; set; } = "FloorDirt";
    public string RoadEdgeTile { get; set; } = "MedievalFloorStone2";
    public float BridgeMinSpacingChunks { get; set; } = 4f;
    public float BridgeAvgSpacingChunks { get; set; } = 8f;
    public float BridgeMaxSpacingChunks { get; set; } = 12f;
    public float BridgeMaxSpanTiles { get; set; } = 28f;
    public float BridgeCurvatureTiles { get; set; } = 1.5f;
    public float StoneBridgeChance { get; set; } = 0.5f;
    public string WoodBridgeTile { get; set; } = "FloorWoodLarge";
    public string WoodBridgeRailing { get; set; } = "WoodRailingScarlatto";
    public string WoodBridgeOuterCornerRailing { get; set; } = "WoodRailingCornerScarlatto";
    public string WoodBridgeCornerRailing { get; set; } = "WoodRailingCornerSmallScarlatto";
    public string StoneBridgeTile { get; set; } = "MedievalFloorStone1";
    public string StoneBridgeRailing { get; set; } = "StoneRailingScarlatto";
    public string StoneBridgeOuterCornerRailing { get; set; } = "StoneRailingCornerScarlatto";
    public string StoneBridgeCornerRailing { get; set; } = "StoneRailingCornerSmallScarlatto";
    public string BridgeRailingUnderlayEntity { get; set; } = "FloorWaterFakeEntity";
    public string BridgeWaterEdgeTile { get; set; } = "FloorSandDesert";

    // Manual Image Maps (PNG layers)
    public string? ContinentMaskPath { get; set; }
    public float ContinentMaskThreshold { get; set; } = 0.5f;
    public float ContinentMaskEdgeWarp { get; set; } = 10f;
    public string? HeightmapPath { get; set; }
    public float HeightmapBlend { get; set; } = 0.85f;
    public string? BiomeMapPath { get; set; }
    public bool BiomeMapEnabled { get; set; } = true;
    public string? RiverMaskPath { get; set; }
    public float RiverMaskThreshold { get; set; } = 0.5f;
    public bool RiverMaskEnabled { get; set; } = true;
    public string? RoadMaskPath { get; set; }
    public float RoadMaskThreshold { get; set; } = 0.5f;
    public bool RoadMaskEnabled { get; set; } = true;
    public bool PaintedRoadAutoBridges { get; set; } = true;

    // Features & Biome Map
    public bool EnableFeatures { get; set; } = true;
    public Dictionary<string, string> Biomes { get; set; } = new();

    // POIs & Authored Zones/Markers
    public List<FixedPoiDto> FixedPois { get; set; } = new();
    public List<RandomPoiDto> RandomPois { get; set; } = new();
    public List<WorldZoneDto> StaticZones { get; set; } = new();
    public List<WorldZoneDto> RiverExclusionZones { get; set; } = new();
    public List<RoadTargetDto> RoadTargetPoints { get; set; } = new();
    public List<RoadLinkDto> RoadLinks { get; set; } = new();
    public List<RoadLinkDto> BlockedRoadLinks { get; set; } = new();
    public List<BridgePointDto> BridgePoints { get; set; } = new();
    public List<CoverageZoneDto> CoverageZones { get; set; } = new();
    public List<AmbientLayerDto> AmbientLayers { get; set; } = new();
    public List<SpawnCurveDto> SpawnCurves { get; set; } = new();
}

public sealed class RoadTypeDto
{
    public string Id { get; set; } = string.Empty;
    public byte ByteId { get; set; } = 1;
    public string Name { get; set; } = string.Empty;
    public string Tile { get; set; } = "FloorDirt";
    public string EdgeTile { get; set; } = string.Empty;
    public string ColorHex { get; set; } = "#8c6239";
    public string BridgeKind { get; set; } = "Auto"; // "Auto" | "Wood" | "Stone"
}

public sealed class BridgeOverrideDto
{
    public string Id { get; set; } = string.Empty;
    public float X { get; set; }
    public float Y { get; set; }
    public bool Disabled { get; set; }
    public string Kind { get; set; } = "Auto";        // "Auto" | "Wood" | "Stone"
    public string Orientation { get; set; } = "Auto"; // "Auto" | "Horizontal" | "Vertical"
    public int WidthTiles { get; set; }               // 0 = auto (Config.BridgeWidth)
    public float? ArchOffsetTiles { get; set; }       // null = auto
    public float RotationDegrees { get; set; }
}

public sealed class CustomBiomeSlotDto
{
    public string Id { get; set; } = string.Empty;
    public byte ByteId { get; set; } = 16;
    public string Label { get; set; } = string.Empty;
    public string Hex { get; set; } = "#5be39d";
}

public sealed class BiomePaletteItemDto
{
    public string Biome { get; set; } = string.Empty;
    public byte Id { get; set; }
    public string Hex { get; set; } = "#ffffff";
    public string Label { get; set; } = string.Empty;
}

public sealed class WorldStateDto
{
    public string RepoPath { get; set; } = string.Empty;
    public string ConfigsPath { get; set; } = string.Empty;
    public string BiomesPath { get; set; } = string.Empty;
    public string PoiPresetsPath { get; set; } = string.Empty;
    public string BackupsDir { get; set; } = string.Empty;
    public WorldGenConfigDto Config { get; set; } = new();
    public List<BiomeDto> Biomes { get; set; } = new();
    public List<PoiPresetDto> PoiPresets { get; set; } = new();
    public Dictionary<string, string> TileColors { get; set; } = new();
    public Dictionary<string, string> DefaultTileColors { get; set; } = new();
    public List<CustomBiomeSlotDto> CustomBiomeSlots { get; set; } = new();
    public List<BridgeOverrideDto> BridgeOverrides { get; set; } = new();
    public List<RoadTypeDto> RoadTypes { get; set; } = new();
    public string? RoadColorHex { get; set; }
    public Dictionary<string, float> ZoneRotations { get; set; } = new();
    public List<string> EnumBiomes { get; set; } = Enum.GetNames<MedievalWorldGenBiome>().ToList();
    public List<string> TemperatureBands { get; set; } = Enum.GetNames<MedievalTemperatureBand>().ToList();
    public List<string> RiverAnchorRoles { get; set; } = Enum.GetNames<MedievalRiverAnchorRole>().ToList();
    public List<BiomePaletteItemDto> BiomePalette { get; set; } = MedievalWorldGenImageMaps.BiomePalette
        .Select(e => new BiomePaletteItemDto { Biome = e.Biome.ToString(), Id = (byte)e.Biome, Hex = e.Hex, Label = e.LabelRu })
        .ToList();
    public int DefaultSeed { get; set; } = 1337;
    public DateTimeOffset LoadedAtUtc { get; set; } = DateTimeOffset.UtcNow;
}

public sealed class SaveResultDto
{
    public bool Ok { get; set; }
    public string BackupDir { get; set; } = string.Empty;
    public List<string> SavedFiles { get; set; } = new();
    public string Message { get; set; } = string.Empty;
}

public sealed class YamlWorldStore
{
    public string RepoPath { get; }
    public string WorldGenDir { get; }
    public string ConfigsPath { get; }
    public string BiomesPath { get; }
    public string PoiPresetsPath { get; }
    public string EditorMetaPath { get; }
    public string BackupsDir { get; }

    private static readonly PropertyInfo ConfigIdProp =
        typeof(MedievalWorldGenConfigPrototype).GetProperty(nameof(MedievalWorldGenConfigPrototype.ID))!;
    private static readonly PropertyInfo BiomeIdProp =
        typeof(MedievalWorldGenBiomePrototype).GetProperty(nameof(MedievalWorldGenBiomePrototype.ID))!;

    public YamlWorldStore(string repoPath, string backupsDir)
    {
        RepoPath = Path.GetFullPath(repoPath);
        WorldGenDir = Path.Combine(RepoPath, "Resources", "Prototypes", "Imperial", "Medieval", "WorldGen");
        ConfigsPath = Path.Combine(WorldGenDir, "world_gen_configs.yml");
        BiomesPath = Path.Combine(WorldGenDir, "biomes.yml");
        PoiPresetsPath = Path.Combine(WorldGenDir, "poi_presets.yml");
        EditorMetaPath = Path.Combine(WorldGenDir, "editor_meta.json");
        BackupsDir = Path.GetFullPath(backupsDir);
    }

    private sealed class EditorMetaDto
    {
        public Dictionary<string, BiomeMetaDto> Biomes { get; set; } = new();
        public Dictionary<string, string> TileColors { get; set; } = new();
        public List<CustomBiomeSlotDto> CustomBiomeSlots { get; set; } = new();
        public List<BridgeOverrideDto> BridgeOverrides { get; set; } = new();
        public List<RoadTypeDto> RoadTypes { get; set; } = new();
        public string? RoadColorHex { get; set; }
        public Dictionary<string, float> ZoneRotations { get; set; } = new();
    }

    private sealed class BiomeMetaDto
    {
        public string? DisplayName { get; set; }
        public string? ColorHex { get; set; }
    }

    private EditorMetaDto LoadEditorMeta()
    {
        try
        {
            if (File.Exists(EditorMetaPath))
            {
                var json = File.ReadAllText(EditorMetaPath);
                var parsed = System.Text.Json.JsonSerializer.Deserialize<EditorMetaDto>(json, new System.Text.Json.JsonSerializerOptions
                {
                    PropertyNameCaseInsensitive = true
                });
                if (parsed != null)
                {
                    parsed.Biomes ??= new();
                    parsed.TileColors ??= new();
                    parsed.CustomBiomeSlots ??= new();
                    parsed.BridgeOverrides ??= new();
                    parsed.RoadTypes ??= new();
                    parsed.ZoneRotations ??= new();
                    return parsed;
                }
            }
        }
        catch (Exception ex)
        {
            Console.WriteLine($"[WARN] Не удалось прочитать {EditorMetaPath}: {ex.Message}");
        }
        return new EditorMetaDto();
    }

    private static bool TryParseHexBytes(string? hex, out byte r, out byte g, out byte b)
    {
        r = 91; g = 227; b = 157;
        if (string.IsNullOrWhiteSpace(hex))
            return false;
        var h = hex.Trim().TrimStart('#');
        if (h.Length == 3)
            h = $"{h[0]}{h[0]}{h[1]}{h[1]}{h[2]}{h[2]}";
        if (h.Length != 6)
            return false;
        return byte.TryParse(h.AsSpan(0, 2), NumberStyles.HexNumber, null, out r) &&
               byte.TryParse(h.AsSpan(2, 2), NumberStyles.HexNumber, null, out g) &&
               byte.TryParse(h.AsSpan(4, 2), NumberStyles.HexNumber, null, out b);
    }

    public static void SyncCustomBiomePalette(List<CustomBiomeSlotDto>? slots)
    {
        if (slots == null || slots.Count == 0)
        {
            MedievalWorldGenImageMaps.CustomBiomePalette = Array.Empty<MedievalBiomePaletteEntry>();
            return;
        }

        var list = new List<MedievalBiomePaletteEntry>(slots.Count);
        foreach (var s in slots)
        {
            if (string.IsNullOrWhiteSpace(s.Id) || s.ByteId < 16 || s.ByteId >= byte.MaxValue)
                continue;
            TryParseHexBytes(s.Hex, out var r, out var g, out var b);
            list.Add(new MedievalBiomePaletteEntry(
                (MedievalWorldGenBiome) s.ByteId,
                r, g, b,
                string.IsNullOrWhiteSpace(s.Hex) ? "#5be39d" : s.Hex.Trim(),
                string.IsNullOrWhiteSpace(s.Label) ? s.Id.Trim() : s.Label.Trim()));
        }

        MedievalWorldGenImageMaps.CustomBiomePalette = list.ToArray();
    }

    public static bool TryResolveBiomeEnum(string name, List<CustomBiomeSlotDto>? customSlots, out MedievalWorldGenBiome result)
    {
        if (Enum.TryParse<MedievalWorldGenBiome>(name, ignoreCase: true, out result))
            return true;
        if (customSlots != null)
        {
            for (var i = 0; i < customSlots.Count; i++)
            {
                var s = customSlots[i];
                if (string.Equals(s.Id, name, StringComparison.OrdinalIgnoreCase) && s.ByteId >= 16 && s.ByteId < byte.MaxValue)
                {
                    result = (MedievalWorldGenBiome) s.ByteId;
                    return true;
                }
            }
        }
        result = default;
        return false;
    }

    public static List<RoadTypeDto> DefaultRoadTypes() =>
    [
        new() { Id = "dirt", ByteId = 1, Name = "Грунтовая", Tile = "FloorDirt", EdgeTile = "", ColorHex = "#8c6239", BridgeKind = "Wood" },
        new() { Id = "stone", ByteId = 2, Name = "Каменная", Tile = "MedievalFloorStone1", EdgeTile = "MedievalFloorStone2", ColorHex = "#7c8ba1", BridgeKind = "Stone" },
        new() { Id = "wood", ByteId = 3, Name = "Деревянная", Tile = "FloorWoodLarge", EdgeTile = "", ColorHex = "#b07c48", BridgeKind = "Wood" }
    ];

    public static bool ParseHexColor(string? hex, out byte r, out byte g, out byte b) => TryParseHexBytes(hex, out r, out g, out b);

    private void SaveEditorMeta(
        List<BiomeDto> biomes,
        Dictionary<string, string> tileColors,
        List<CustomBiomeSlotDto> customSlots,
        List<BridgeOverrideDto>? bridgeOverrides = null,
        Dictionary<string, float>? zoneRotations = null,
        List<RoadTypeDto>? roadTypes = null,
        string? roadColorHex = null)
    {
        var meta = new EditorMetaDto();
        foreach (var b in biomes)
        {
            var dn = string.IsNullOrWhiteSpace(b.DisplayName) ? null : b.DisplayName.Trim();
            var ch = string.IsNullOrWhiteSpace(b.ColorHex) ? null : b.ColorHex.Trim();
            if (dn != null || ch != null)
                meta.Biomes[b.Id] = new BiomeMetaDto { DisplayName = dn, ColorHex = ch };
        }
        foreach (var (tileId, hex) in tileColors)
        {
            if (!string.IsNullOrWhiteSpace(tileId) && !string.IsNullOrWhiteSpace(hex))
                meta.TileColors[tileId.Trim()] = hex.Trim();
        }
        foreach (var s in customSlots)
        {
            if (!string.IsNullOrWhiteSpace(s.Id) && s.ByteId >= 16 && s.ByteId < byte.MaxValue)
                meta.CustomBiomeSlots.Add(s);
        }
        if (bridgeOverrides != null)
        {
            foreach (var bo in bridgeOverrides)
            {
                if (bo != null && !string.IsNullOrWhiteSpace(bo.Id))
                    meta.BridgeOverrides.Add(bo);
            }
        }
        if (roadTypes != null)
        {
            foreach (var rt in roadTypes)
            {
                if (rt != null && !string.IsNullOrWhiteSpace(rt.Id) && rt.ByteId >= 1 && rt.ByteId < byte.MaxValue)
                    meta.RoadTypes.Add(rt);
            }
        }
        if (!string.IsNullOrWhiteSpace(roadColorHex))
            meta.RoadColorHex = roadColorHex.Trim();
        if (zoneRotations != null)
        {
            foreach (var (k, v) in zoneRotations)
            {
                if (!string.IsNullOrWhiteSpace(k) && MathF.Abs(v) > 0.05f)
                    meta.ZoneRotations[k.Trim()] = MathF.Round(v, 2);
            }
        }
        var json = System.Text.Json.JsonSerializer.Serialize(meta, new System.Text.Json.JsonSerializerOptions
        {
            WriteIndented = true,
            PropertyNamingPolicy = System.Text.Json.JsonNamingPolicy.CamelCase
        });
        WriteAtomic(EditorMetaPath, json);
    }

    public WorldStateDto Load()
    {
        var biomes = LoadBiomes();
        var meta = LoadEditorMeta();
        SyncCustomBiomePalette(meta.CustomBiomeSlots);
        foreach (var b in biomes)
        {
            if (meta.Biomes.TryGetValue(b.Id, out var bm))
            {
                if (!string.IsNullOrWhiteSpace(bm.DisplayName))
                    b.DisplayName = bm.DisplayName;
                if (!string.IsNullOrWhiteSpace(bm.ColorHex))
                    b.ColorHex = bm.ColorHex;
            }
        }

        var state = new WorldStateDto
        {
            RepoPath = RepoPath,
            ConfigsPath = ConfigsPath,
            BiomesPath = BiomesPath,
            PoiPresetsPath = PoiPresetsPath,
            BackupsDir = BackupsDir,
            Config = LoadConfig(),
            Biomes = biomes,
            PoiPresets = LoadPoiPresets(),
            TileColors = new Dictionary<string, string>(meta.TileColors, StringComparer.Ordinal),
            DefaultTileColors = new Dictionary<string, string>(WorldRenderService.DefaultTileColors, StringComparer.Ordinal),
            CustomBiomeSlots = meta.CustomBiomeSlots,
            BridgeOverrides = meta.BridgeOverrides,
            RoadTypes = meta.RoadTypes.Count > 0 ? meta.RoadTypes : DefaultRoadTypes(),
            RoadColorHex = string.IsNullOrWhiteSpace(meta.RoadColorHex) ? "#74563a" : meta.RoadColorHex,
            ZoneRotations = new Dictionary<string, float>(meta.ZoneRotations, StringComparer.Ordinal),
            LoadedAtUtc = DateTimeOffset.UtcNow
        };
        return state;
    }

    public SaveResultDto Save(
        WorldGenConfigDto config,
        List<BiomeDto> biomes,
        List<PoiPresetDto> poiPresets,
        bool saveConfig = true,
        bool saveBiomes = true,
        bool savePois = true,
        Dictionary<string, string>? tileColors = null,
        List<CustomBiomeSlotDto>? customSlots = null,
        List<BridgeOverrideDto>? bridgeOverrides = null,
        Dictionary<string, float>? zoneRotations = null,
        List<RoadTypeDto>? roadTypes = null,
        string? roadColorHex = null)
    {
        if (string.IsNullOrWhiteSpace(config.Id))
            throw new InvalidOperationException("ID конфига генератора не может быть пустым.");

        if (config.IslandRadius < 24f)
            throw new InvalidOperationException("islandRadius должен быть не меньше 24.");

        var biomeIds = new HashSet<string>(StringComparer.Ordinal);
        foreach (var b in biomes)
        {
            if (string.IsNullOrWhiteSpace(b.Id))
                throw new InvalidOperationException("Обнаружен биом с пустым ID.");
            if (!biomeIds.Add(b.Id))
                throw new InvalidOperationException($"Дублирующийся ID биома: {b.Id}");
        }

        var presetIds = new HashSet<string>(StringComparer.Ordinal);
        foreach (var p in poiPresets)
        {
            if (string.IsNullOrWhiteSpace(p.Id))
                throw new InvalidOperationException("Обнаружен POI-пресет с пустым ID.");
            if (!presetIds.Add(p.Id))
                throw new InvalidOperationException($"Дублирующийся ID POI-пресета: {p.Id}");
        }

        Directory.CreateDirectory(BackupsDir);
        var backupStamp = DateTime.Now.ToString("yyyyMMdd_HHmmss", CultureInfo.InvariantCulture);
        var backupFolder = Path.Combine(BackupsDir, backupStamp);
        Directory.CreateDirectory(backupFolder);

        var saved = new List<string>();
        void BackupIfExists(string filePath)
        {
            if (File.Exists(filePath))
                File.Copy(filePath, Path.Combine(backupFolder, Path.GetFileName(filePath)), overwrite: true);
        }

        if (saveConfig)
        {
            BackupIfExists(ConfigsPath);
            WriteAtomic(ConfigsPath, SerializeConfigYaml(config));
            saved.Add("world_gen_configs.yml");
        }

        if (saveBiomes)
        {
            BackupIfExists(BiomesPath);
            WriteAtomic(BiomesPath, SerializeBiomesYaml(biomes));
            saved.Add("biomes.yml");

            // Visual editor metadata (displayName, biome colorHex, tileColors) lives in a sidecar JSON
            // so SS14 YAML prototype validation is never broken by extra fields.
            BackupIfExists(EditorMetaPath);
            SyncCustomBiomePalette(customSlots);
            SaveEditorMeta(
                biomes,
                tileColors ?? new Dictionary<string, string>(),
                customSlots ?? new List<CustomBiomeSlotDto>(),
                bridgeOverrides,
                zoneRotations,
                roadTypes,
                roadColorHex);
            saved.Add("editor_meta.json");
        }

        if (savePois)
        {
            BackupIfExists(PoiPresetsPath);
            WriteAtomic(PoiPresetsPath, SerializePoiPresetsYaml(poiPresets));
            saved.Add("poi_presets.yml");
        }

        return new SaveResultDto
        {
            Ok = true,
            BackupDir = backupFolder,
            SavedFiles = saved,
            Message = $"Сохранено: {string.Join(", ", saved)}. Резервная копия: {backupFolder}"
        };
    }

    public List<string> ListBackups()
    {
        if (!Directory.Exists(BackupsDir))
            return new List<string>();

        return Directory.GetDirectories(BackupsDir)
            .Select(Path.GetFileName)
            .Where(n => !string.IsNullOrEmpty(n))
            .OrderByDescending(n => n)
            .Take(25)
            .ToList()!;
    }

    private static void WriteAtomic(string path, string content)
    {
        Directory.CreateDirectory(Path.GetDirectoryName(path)!);
        var tmp = path + ".spwg.tmp";
        File.WriteAllText(tmp, content, new System.Text.UTF8Encoding(encoderShouldEmitUTF8Identifier: false));
        File.Move(tmp, path, overwrite: true);
    }

    #region Conversion to real SS14 Prototypes

    public static MedievalWorldGenConfigPrototype ToConfigPrototype(WorldGenConfigDto d, List<CustomBiomeSlotDto>? customSlots = null)
    {
        var cfg = new MedievalWorldGenConfigPrototype
        {
            IslandRadius = MathF.Max(24f, d.IslandRadius),
            IslandCoastWidth = MathF.Max(1f, d.IslandCoastWidth),
            ContinentEllipticity = Math.Clamp(d.ContinentEllipticity, 0f, 0.55f),
            ContinentPeninsulaStrength = Math.Clamp(d.ContinentPeninsulaStrength, 0f, 0.55f),
            ContinentBayDepth = Math.Clamp(d.ContinentBayDepth, 0f, 0.60f),
            ContinentDetailAmplitude = Math.Clamp(d.ContinentDetailAmplitude, 0f, 0.25f),
            IslandWarpAmplitude = MathF.Max(0f, d.IslandWarpAmplitude),
            IslandWarpFrequency = MathF.Max(0.00001f, d.IslandWarpFrequency),
            CoastBandNoiseFrequency = MathF.Max(0.0001f, d.CoastBandNoiseFrequency),

            BeachMinTiles = Math.Max(0, d.BeachMinTiles),
            BeachMaxTiles = Math.Max(Math.Max(0, d.BeachMinTiles), d.BeachMaxTiles),
            CoastSandWaterMinTiles = Math.Max(0, d.CoastSandWaterMinTiles),
            CoastSandWaterMaxTiles = Math.Max(Math.Max(0, d.CoastSandWaterMinTiles), d.CoastSandWaterMaxTiles),
            CoastDeepSeabedTiles = Math.Max(0, d.CoastDeepSeabedTiles),
            CoastShallowsWaterTiles = Math.Max(0, d.CoastShallowsWaterTiles),
            CoastShallowsEmptyTiles = Math.Max(0, d.CoastShallowsEmptyTiles),

            RiverBeachMinTiles = Math.Max(0, d.RiverBeachMinTiles),
            RiverBeachMaxTiles = Math.Max(Math.Max(0, d.RiverBeachMinTiles), d.RiverBeachMaxTiles),
            RiverShallowMinTiles = Math.Max(0, d.RiverShallowMinTiles),
            RiverShallowMaxTiles = Math.Max(Math.Max(0, d.RiverShallowMinTiles), d.RiverShallowMaxTiles),

            BiomeMinSizeTiles = Math.Max(8, d.BiomeMinSizeTiles),
            BiomeMaxSizeTiles = Math.Max(Math.Max(8, d.BiomeMinSizeTiles), d.BiomeMaxSizeTiles),
            BiomeDiffusionRadiusTiles = MathF.Max(0f, d.BiomeDiffusionRadiusTiles),
            BiomeDiffusionStrength = Math.Clamp(d.BiomeDiffusionStrength, 0f, 1f),
            BiomeDiffusionNoiseFrequency = Math.Clamp(d.BiomeDiffusionNoiseFrequency, 0.01f, 2f),

            ContinentalFrequency = MathF.Max(0.00001f, d.ContinentalFrequency),
            ElevationFrequency = MathF.Max(0.00001f, d.ElevationFrequency),
            ElevationOctaves = Math.Clamp(d.ElevationOctaves, 1, 8),
            TemperatureFrequency = MathF.Max(0.00001f, d.TemperatureFrequency),
            HumidityFrequency = MathF.Max(0.00001f, d.HumidityFrequency),

            TempVeryColdMax = d.TempVeryColdMax,
            TempColdMax = MathF.Max(d.TempVeryColdMax, d.TempColdMax),
            TempNormalMax = MathF.Max(MathF.Max(d.TempVeryColdMax, d.TempColdMax), d.TempNormalMax),
            TempWarmMax = MathF.Max(MathF.Max(MathF.Max(d.TempVeryColdMax, d.TempColdMax), d.TempNormalMax), d.TempWarmMax),

            HillsThreshold = d.HillsThreshold,
            MountainThreshold = MathF.Max(d.HillsThreshold, d.MountainThreshold),

            EnableRivers = d.EnableRivers,
            EnableAuthoredRivers = d.EnableAuthoredRivers,
            EnableProceduralRiverCapture = d.EnableProceduralRiverCapture,
            ProceduralRiverCount = Math.Clamp(d.ProceduralRiverCount, 0, 20),
            RiverMinWidth = MathF.Max(4f, d.RiverMinWidth),
            RiverMaxWidth = MathF.Max(MathF.Max(4f, d.RiverMinWidth), d.RiverMaxWidth),
            RiverMeanderStrength = Math.Clamp(d.RiverMeanderStrength, 0f, 2f),
            RiverStaticChunkPadding = MathF.Max(0f, d.RiverStaticChunkPadding),
            RiverFrequency = MathF.Max(0.00001f, d.RiverFrequency),
            RiverRidgeThreshold = Math.Clamp(d.RiverRidgeThreshold, 0f, 1f),

            EnableRoads = d.EnableRoads,
            EnableBridges = d.EnableBridges,
            RoadWidth = MathF.Max(1f, d.RoadWidth),
            BridgeWidth = MathF.Max(1f, d.BridgeWidth),
            RoadWarpAmplitude = MathF.Max(0f, d.RoadWarpAmplitude),
            RoadWarpFrequency = MathF.Max(0.0001f, d.RoadWarpFrequency),
            GenerateDefaultRoadLoop = d.GenerateDefaultRoadLoop,
            RoadTile = NullToEmpty(d.RoadTile, "FloorDirt"),
            RoadEdgeTile = NullToEmpty(d.RoadEdgeTile, "MedievalFloorStone2"),
            BridgeMinSpacingChunks = MathF.Max(1f, d.BridgeMinSpacingChunks),
            BridgesOnlyOnRoadsOrMarkers = d.BridgesOnlyOnRoadsOrMarkers,
            BridgeMaxSpacingChunks = MathF.Max(MathF.Max(1f, d.BridgeMinSpacingChunks), d.BridgeMaxSpacingChunks),
            BridgeAvgSpacingChunks = Math.Clamp(
                d.BridgeAvgSpacingChunks,
                MathF.Max(1f, d.BridgeMinSpacingChunks),
                MathF.Max(MathF.Max(1f, d.BridgeMinSpacingChunks), d.BridgeMaxSpacingChunks)),
            BridgeMaxSpanTiles = MathF.Max(8f, d.BridgeMaxSpanTiles),
            BridgeCurvatureTiles = MathF.Max(0f, d.BridgeCurvatureTiles),
            StoneBridgeChance = Math.Clamp(d.StoneBridgeChance, 0f, 1f),
            WoodBridgeTile = NullToEmpty(d.WoodBridgeTile, "FloorWoodLarge"),
            WoodBridgeRailing = NullToEmpty(d.WoodBridgeRailing, "WoodRailingScarlatto"),
            WoodBridgeOuterCornerRailing = NullToEmpty(d.WoodBridgeOuterCornerRailing, "WoodRailingCornerScarlatto"),
            WoodBridgeCornerRailing = NullToEmpty(d.WoodBridgeCornerRailing, "WoodRailingCornerSmallScarlatto"),
            StoneBridgeTile = NullToEmpty(d.StoneBridgeTile, "MedievalFloorStone1"),
            StoneBridgeRailing = NullToEmpty(d.StoneBridgeRailing, "StoneRailingScarlatto"),
            StoneBridgeOuterCornerRailing = NullToEmpty(d.StoneBridgeOuterCornerRailing, "StoneRailingCornerScarlatto"),
            StoneBridgeCornerRailing = NullToEmpty(d.StoneBridgeCornerRailing, "StoneRailingCornerSmallScarlatto"),
            BridgeRailingUnderlayEntity = NullToEmpty(d.BridgeRailingUnderlayEntity, "FloorWaterFakeEntity"),
            BridgeWaterEdgeTile = NullToEmpty(d.BridgeWaterEdgeTile, "FloorSandDesert"),

            ContinentMaskPath = EmptyToNull(d.ContinentMaskPath),
            ContinentMaskThreshold = Math.Clamp(d.ContinentMaskThreshold, 0.05f, 0.95f),
            ContinentMaskEdgeWarp = MathF.Max(0f, d.ContinentMaskEdgeWarp),
            HeightmapPath = EmptyToNull(d.HeightmapPath),
            HeightmapBlend = Math.Clamp(d.HeightmapBlend, 0f, 1f),
            BiomeMapPath = EmptyToNull(d.BiomeMapPath),
            BiomeMapEnabled = d.BiomeMapEnabled,
            RiverMaskPath = EmptyToNull(d.RiverMaskPath),
            RiverMaskThreshold = Math.Clamp(d.RiverMaskThreshold, 0.05f, 0.95f),
            RiverMaskEnabled = d.RiverMaskEnabled,
            RoadMaskPath = EmptyToNull(d.RoadMaskPath),
            RoadMaskThreshold = Math.Clamp(d.RoadMaskThreshold, 0.05f, 0.95f),
            RoadMaskEnabled = d.RoadMaskEnabled,
            PaintedRoadAutoBridges = d.PaintedRoadAutoBridges,

            EnableFeatures = d.EnableFeatures,
            Biomes = new Dictionary<MedievalWorldGenBiome, ProtoId<MedievalWorldGenBiomePrototype>>(),
            FixedPois = new List<MedievalFixedPoiEntry>(),
            RandomPois = new List<MedievalRandomPoiRule>(),
            StaticZones = new List<MedievalWorldZoneEntry>(),
            RiverExclusionZones = new List<MedievalWorldZoneEntry>(),
            RoadTargetPoints = new List<MedievalRoadTargetEntry>(),
            RoadLinks = new List<MedievalRoadLinkEntry>(),
            BlockedRoadLinks = new List<MedievalRoadLinkEntry>(),
            BridgePoints = new List<MedievalBridgePointEntry>(),
            CoverageZones = new List<MedievalCoverageZoneEntry>(),
            AmbientLayers = new List<MedievalAmbientLayerEntry>(),
            SpawnCurves = new List<MedievalSpawnCurveEntry>()
        };

        ConfigIdProp.SetValue(cfg, string.IsNullOrWhiteSpace(d.Id) ? "MedievalDefaultWorldGen" : d.Id.Trim());

        foreach (var (k, v) in d.Biomes)
        {
            if (TryResolveBiomeEnum(k, customSlots, out var biomeEnum) && !string.IsNullOrWhiteSpace(v))
                cfg.Biomes[biomeEnum] = new ProtoId<MedievalWorldGenBiomePrototype>(v.Trim());
        }

        foreach (var fp in d.FixedPois)
        {
            if (string.IsNullOrWhiteSpace(fp.Preset))
                continue;
            cfg.FixedPois.Add(new MedievalFixedPoiEntry
            {
                Preset = new ProtoId<MedievalPoiPresetPrototype>(fp.Preset.Trim()),
                Position = new Vector2(fp.X, fp.Y),
                RotationDegrees = fp.RotationDegrees
            });
        }

        foreach (var rp in d.RandomPois)
        {
            if (string.IsNullOrWhiteSpace(rp.Preset))
                continue;
            cfg.RandomPois.Add(new MedievalRandomPoiRule
            {
                Preset = new ProtoId<MedievalPoiPresetPrototype>(rp.Preset.Trim()),
                Count = Math.Max(0, rp.Count),
                MinDistanceFromOrigin = MathF.Max(0f, rp.MinDistanceFromOrigin),
                MaxDistanceFromOrigin = MathF.Max(0f, rp.MaxDistanceFromOrigin),
                MaxAttemptsPerPoi = Math.Max(1, rp.MaxAttemptsPerPoi)
            });
        }

        foreach (var sz in d.StaticZones)
        {
            if (!Enum.TryParse<MedievalZoneShape>(sz.Shape, ignoreCase: true, out var shape))
                shape = MedievalZoneShape.Rect;
            cfg.StaticZones.Add(new MedievalWorldZoneEntry
            {
                Id = sz.Id ?? string.Empty,
                Name = sz.Name ?? string.Empty,
                Shape = shape,
                MinX = MathF.Min(sz.MinX, sz.MaxX),
                MinY = MathF.Min(sz.MinY, sz.MaxY),
                MaxX = MathF.Max(sz.MinX, sz.MaxX),
                MaxY = MathF.Max(sz.MinY, sz.MaxY),
                RegisterHub = sz.RegisterHub
            });
        }

        foreach (var ez in d.RiverExclusionZones)
        {
            if (!Enum.TryParse<MedievalZoneShape>(ez.Shape, ignoreCase: true, out var shape))
                shape = MedievalZoneShape.Rect;
            cfg.RiverExclusionZones.Add(new MedievalWorldZoneEntry
            {
                Name = ez.Name ?? string.Empty,
                Shape = shape,
                MinX = MathF.Min(ez.MinX, ez.MaxX),
                MinY = MathF.Min(ez.MinY, ez.MaxY),
                MaxX = MathF.Max(ez.MinX, ez.MaxX),
                MaxY = MathF.Max(ez.MinY, ez.MaxY),
                RegisterHub = false
            });
        }

        foreach (var rt in d.RoadTargetPoints)
        {
            cfg.RoadTargetPoints.Add(new MedievalRoadTargetEntry
            {
                Id = rt.Id ?? string.Empty,
                Name = rt.Name ?? string.Empty,
                X = rt.X,
                Y = rt.Y
            });
        }

        foreach (var rl in d.RoadLinks)
        {
            if (string.IsNullOrWhiteSpace(rl.From) || string.IsNullOrWhiteSpace(rl.To))
                continue;
            cfg.RoadLinks.Add(new MedievalRoadLinkEntry { From = rl.From.Trim(), To = rl.To.Trim() });
        }

        foreach (var bl in d.BlockedRoadLinks)
        {
            if (string.IsNullOrWhiteSpace(bl.From) || string.IsNullOrWhiteSpace(bl.To))
                continue;
            cfg.BlockedRoadLinks.Add(new MedievalRoadLinkEntry { From = bl.From.Trim(), To = bl.To.Trim() });
        }

        foreach (var bp in d.BridgePoints)
        {
            if (!Enum.TryParse<MedievalBridgeMarkerKind>(bp.Kind, ignoreCase: true, out var kind))
                kind = MedievalBridgeMarkerKind.Auto;
            cfg.BridgePoints.Add(new MedievalBridgePointEntry
            {
                Name = bp.Name ?? string.Empty,
                X = bp.X,
                Y = bp.Y,
                Kind = kind
            });
        }

        foreach (var cz in d.CoverageZones)
        {
            if (!Enum.TryParse<MedievalZoneShape>(cz.Shape, ignoreCase: true, out var shape))
                shape = MedievalZoneShape.Rect;
            cfg.CoverageZones.Add(new MedievalCoverageZoneEntry
            {
                Id = cz.Id ?? string.Empty,
                Name = cz.Name ?? string.Empty,
                PrototypeId = cz.PrototypeId ?? string.Empty,
                Radius = MathF.Max(1f, cz.Radius),
                OverlapFactor = Math.Clamp(cz.OverlapFactor, 0.45f, 1.6f),
                Shape = shape,
                MinX = MathF.Min(cz.MinX, cz.MaxX),
                MinY = MathF.Min(cz.MinY, cz.MaxY),
                MaxX = MathF.Max(cz.MinX, cz.MaxX),
                MaxY = MathF.Max(cz.MinY, cz.MaxY),
                AvoidWater = cz.AvoidWater
            });
        }

        foreach (var al in d.AmbientLayers)
        {
            if (string.IsNullOrWhiteSpace(al.Id))
                continue;
            var entry = new MedievalAmbientLayerEntry
            {
                Id = al.Id.Trim(),
                Name = al.Name ?? string.Empty,
                PrototypeId = al.PrototypeId ?? string.Empty,
                Radius = MathF.Max(1f, al.Radius),
                OverlapFactor = Math.Clamp(al.OverlapFactor, 0.45f, 1.6f),
                MaskPath = EmptyToNull(al.MaskPath),
                Threshold = Math.Clamp(al.Threshold, 0.05f, 0.95f),
                ColorHex = NullToEmpty(al.ColorHex, "#5be39d"),
                Enabled = al.Enabled,
                AvoidWater = al.AvoidWater,
                ExclusiveGroup = al.ExclusiveGroup?.Trim() ?? string.Empty,
                Priority = al.Priority,
                DisabledEmitters = new List<MedievalTileCoordEntry>()
            };
            foreach (var de in al.DisabledEmitters)
                entry.DisabledEmitters.Add(new MedievalTileCoordEntry { X = de.X, Y = de.Y });
            cfg.AmbientLayers.Add(entry);
        }

        foreach (var sc in d.SpawnCurves)
        {
            var entry = new MedievalSpawnCurveEntry
            {
                Id = sc.Id?.Trim() ?? string.Empty,
                Name = sc.Name ?? string.Empty,
                Kind = string.Equals(sc.Kind, "LocationLine", StringComparison.OrdinalIgnoreCase) ? "LocationLine" : "Spawn",
                PrototypeId = sc.PrototypeId ?? string.Empty,
                Variants = new List<MedievalSpawnCurveVariantEntry>(),
                Spacing = MathF.Max(0.5f, sc.Spacing),
                SpacingJitter = MathF.Max(0f, sc.SpacingJitter),
                LateralOffset = sc.LateralOffset,
                LateralSpread = MathF.Max(0f, sc.LateralSpread),
                Closed = sc.Closed,
                AlignToTangent = false,
                RotationOffsetDegrees = 0f,
                Enabled = sc.Enabled,
                AvoidWater = sc.AvoidWater,
                BlocksSpawn = sc.BlocksSpawn,
                ColorHex = NullToEmpty(sc.ColorHex, "#ff9f43"),
                Nodes = new List<MedievalCurveNodeEntry>()
            };
            foreach (var v in sc.Variants)
            {
                if (string.IsNullOrWhiteSpace(v.PrototypeId))
                    continue;
                entry.Variants.Add(new MedievalSpawnCurveVariantEntry
                {
                    PrototypeId = v.PrototypeId.Trim(),
                    Weight = MathF.Max(0f, v.Weight)
                });
            }
            foreach (var nd in sc.Nodes)
            {
                entry.Nodes.Add(new MedievalCurveNodeEntry
                {
                    X = nd.X,
                    Y = nd.Y,
                    InDx = nd.InDx,
                    InDy = nd.InDy,
                    OutDx = nd.OutDx,
                    OutDy = nd.OutDy,
                    Smooth = nd.Smooth
                });
            }
            cfg.SpawnCurves.Add(entry);
        }

        return cfg;
    }

    public static Dictionary<MedievalWorldGenBiome, MedievalWorldGenBiomePrototype> ToBiomePrototypeMap(
        WorldGenConfigDto config,
        List<BiomeDto> biomes,
        List<CustomBiomeSlotDto>? customSlots = null)
    {
        var byId = new Dictionary<string, MedievalWorldGenBiomePrototype>(StringComparer.Ordinal);
        foreach (var b in biomes)
        {
            if (string.IsNullOrWhiteSpace(b.Id))
                continue;

            Enum.TryParse<MedievalTemperatureBand>(b.TemperatureBand, ignoreCase: true, out var band);
            var proto = new MedievalWorldGenBiomePrototype
            {
                Tile = NullToEmpty(b.Tile, "FloorPlanetGrass"),
                VariantTile = EmptyToNull(b.VariantTile),
                VariantChance = Math.Clamp(b.VariantChance, 0f, 1f),
                TileVariants = b.TileVariants
                    .Where(v => !string.IsNullOrWhiteSpace(v.Tile))
                    .Select(v => new MedievalBiomeTileVariant
                    {
                        Tile = v.Tile.Trim(),
                        Chance = Math.Clamp(v.Chance, 0f, 1f)
                    }).ToList(),
                WaterEntity = EmptyToNull(b.WaterEntity),
                DeepWaterTile = EmptyToNull(b.DeepWaterTile),
                DeepWaterEntity = EmptyToNull(b.DeepWaterEntity),
                IsWater = b.IsWater,
                TemperatureBand = band,
                BeachLayers = b.BeachLayers == null
                    ? null
                    : new MedievalBeachLayersConfig
                    {
                        ShallowRiverTile = NullToEmpty(b.BeachLayers.ShallowRiverTile, "FloorDesert"),
                        ShallowRiverEntity = EmptyToNull(b.BeachLayers.ShallowRiverEntity),
                        DeepWaterTile = NullToEmpty(b.BeachLayers.DeepWaterTile, "InvisibleFloorSpace"),
                        DeepWaterEntity = EmptyToNull(b.BeachLayers.DeepWaterEntity),
                        ShallowsWaterTile = NullToEmpty(b.BeachLayers.ShallowsWaterTile, "InvisibleFloorSpace"),
                        ShallowsWaterEntity = EmptyToNull(b.BeachLayers.ShallowsWaterEntity),
                        ShallowsEmptyTile = NullToEmpty(b.BeachLayers.ShallowsEmptyTile, "InvisibleFloorSpace"),
                        ShallowsEmptyEntity = EmptyToNull(b.BeachLayers.ShallowsEmptyEntity)
                    },
                Features = b.Features
                    .Where(f => f.Prototypes.Any(p => !string.IsNullOrWhiteSpace(p)))
                    .Select(f => new MedievalBiomeFeatureRule
                    {
                        Id = f.Id?.Trim() ?? string.Empty,
                        Prototypes = f.Prototypes.Where(p => !string.IsNullOrWhiteSpace(p)).Select(p => p.Trim()).ToList(),
                        Chance = Math.Clamp(f.Chance, 0f, 1f),
                        CellSize = Math.Max(1, f.CellSize),
                        BlocksSpawn = f.BlocksSpawn,
                        RandomRotation = f.RandomRotation,
                        Salt = f.Salt
                    }).ToList()
            };
            BiomeIdProp.SetValue(proto, b.Id.Trim());
            byId[b.Id.Trim()] = proto;
        }

        var map = new Dictionary<MedievalWorldGenBiome, MedievalWorldGenBiomePrototype>();
        foreach (var (k, protoId) in config.Biomes)
        {
            if (TryResolveBiomeEnum(k, customSlots, out var biomeEnum) &&
                byId.TryGetValue(protoId.Trim(), out var proto))
            {
                map[biomeEnum] = proto;
            }
        }

        return map;
    }

    #endregion

    #region YAML Parsing

    private static YamlSequenceNode? LoadRootSequence(string filePath)
    {
        if (!File.Exists(filePath))
            return null;

        var text = File.ReadAllText(filePath);
        if (string.IsNullOrWhiteSpace(text))
            return null;

        var stream = new YamlStream();
        using var reader = new StringReader(text);
        stream.Load(reader);
        if (stream.Documents.Count == 0)
            return null;

        return stream.Documents[0].RootNode as YamlSequenceNode;
    }

    private WorldGenConfigDto LoadConfig()
    {
        var dto = new WorldGenConfigDto();
        var root = LoadRootSequence(ConfigsPath);
        if (root == null)
            return dto;

        foreach (var node in root.Children)
        {
            if (node is not YamlMappingNode map)
                continue;
            if (!string.Equals(GetStr(map, "type"), "medievalWorldGenConfig", StringComparison.Ordinal))
                continue;

            dto.Id = GetStr(map, "id", dto.Id);
            dto.IslandRadius = GetFloat(map, "islandRadius", dto.IslandRadius);
            dto.IslandCoastWidth = GetFloat(map, "islandCoastWidth", dto.IslandCoastWidth);
            dto.ContinentEllipticity = GetFloat(map, "continentEllipticity", dto.ContinentEllipticity);
            dto.ContinentPeninsulaStrength = GetFloat(map, "continentPeninsulaStrength", dto.ContinentPeninsulaStrength);
            dto.ContinentBayDepth = GetFloat(map, "continentBayDepth", dto.ContinentBayDepth);
            dto.ContinentDetailAmplitude = GetFloat(map, "continentDetailAmplitude", dto.ContinentDetailAmplitude);
            dto.IslandWarpAmplitude = GetFloat(map, "islandWarpAmplitude", dto.IslandWarpAmplitude);
            dto.IslandWarpFrequency = GetFloat(map, "islandWarpFrequency", dto.IslandWarpFrequency);
            dto.CoastBandNoiseFrequency = GetFloat(map, "coastBandNoiseFrequency", dto.CoastBandNoiseFrequency);

            dto.BeachMinTiles = GetInt(map, "beachMinTiles", dto.BeachMinTiles);
            dto.BeachMaxTiles = GetInt(map, "beachMaxTiles", dto.BeachMaxTiles);
            dto.CoastSandWaterMinTiles = GetInt(map, "coastSandWaterMinTiles", dto.CoastSandWaterMinTiles);
            dto.CoastSandWaterMaxTiles = GetInt(map, "coastSandWaterMaxTiles", dto.CoastSandWaterMaxTiles);
            dto.CoastDeepSeabedTiles = GetInt(map, "coastDeepSeabedTiles", dto.CoastDeepSeabedTiles);
            dto.CoastShallowsWaterTiles = GetInt(map, "coastShallowsWaterTiles", dto.CoastShallowsWaterTiles);
            dto.CoastShallowsEmptyTiles = GetInt(map, "coastShallowsEmptyTiles", dto.CoastShallowsEmptyTiles);

            dto.RiverBeachMinTiles = GetInt(map, "riverBeachMinTiles", dto.RiverBeachMinTiles);
            dto.RiverBeachMaxTiles = GetInt(map, "riverBeachMaxTiles", dto.RiverBeachMaxTiles);
            dto.RiverShallowMinTiles = GetInt(map, "riverShallowMinTiles", dto.RiverShallowMinTiles);
            dto.RiverShallowMaxTiles = GetInt(map, "riverShallowMaxTiles", dto.RiverShallowMaxTiles);

            dto.BiomeMinSizeTiles = GetInt(map, "biomeMinSizeTiles", dto.BiomeMinSizeTiles);
            dto.BiomeMaxSizeTiles = GetInt(map, "biomeMaxSizeTiles", dto.BiomeMaxSizeTiles);
            dto.BiomeDiffusionRadiusTiles = GetFloat(map, "biomeDiffusionRadiusTiles", dto.BiomeDiffusionRadiusTiles);
            dto.BiomeDiffusionStrength = GetFloat(map, "biomeDiffusionStrength", dto.BiomeDiffusionStrength);
            dto.BiomeDiffusionNoiseFrequency = GetFloat(map, "biomeDiffusionNoiseFrequency", dto.BiomeDiffusionNoiseFrequency);

            dto.ContinentalFrequency = GetFloat(map, "continentalFrequency", dto.ContinentalFrequency);
            dto.ElevationFrequency = GetFloat(map, "elevationFrequency", dto.ElevationFrequency);
            dto.ElevationOctaves = GetInt(map, "elevationOctaves", dto.ElevationOctaves);
            dto.TemperatureFrequency = GetFloat(map, "temperatureFrequency", dto.TemperatureFrequency);
            dto.HumidityFrequency = GetFloat(map, "humidityFrequency", dto.HumidityFrequency);

            dto.TempVeryColdMax = GetFloat(map, "tempVeryColdMax", dto.TempVeryColdMax);
            dto.TempColdMax = GetFloat(map, "tempColdMax", dto.TempColdMax);
            dto.TempNormalMax = GetFloat(map, "tempNormalMax", dto.TempNormalMax);
            dto.TempWarmMax = GetFloat(map, "tempWarmMax", dto.TempWarmMax);

            dto.HillsThreshold = GetFloat(map, "hillsThreshold", dto.HillsThreshold);
            dto.MountainThreshold = GetFloat(map, "mountainThreshold", dto.MountainThreshold);

            dto.EnableRivers = GetBool(map, "enableRivers", dto.EnableRivers);
            dto.EnableAuthoredRivers = GetBool(map, "enableAuthoredRivers", dto.EnableAuthoredRivers);
            dto.EnableProceduralRiverCapture = GetBool(map, "enableProceduralRiverCapture", dto.EnableProceduralRiverCapture);
            dto.ProceduralRiverCount = GetInt(map, "proceduralRiverCount", dto.ProceduralRiverCount);
            dto.RiverMinWidth = GetFloat(map, "riverMinWidth", dto.RiverMinWidth);
            dto.RiverMaxWidth = GetFloat(map, "riverMaxWidth", dto.RiverMaxWidth);
            dto.RiverMeanderStrength = GetFloat(map, "riverMeanderStrength", dto.RiverMeanderStrength);
            dto.RiverStaticChunkPadding = GetFloat(map, "riverStaticChunkPadding", dto.RiverStaticChunkPadding);
            dto.RiverFrequency = GetFloat(map, "riverFrequency", dto.RiverFrequency);
            dto.RiverRidgeThreshold = GetFloat(map, "riverRidgeThreshold", dto.RiverRidgeThreshold);

            dto.EnableRoads = GetBool(map, "enableRoads", dto.EnableRoads);
            dto.EnableBridges = GetBool(map, "enableBridges", dto.EnableBridges);
            dto.RoadWidth = GetFloat(map, "roadWidth", dto.RoadWidth);
            dto.BridgeWidth = GetFloat(map, "bridgeWidth", dto.BridgeWidth);
            dto.RoadWarpAmplitude = GetFloat(map, "roadWarpAmplitude", dto.RoadWarpAmplitude);
            dto.RoadWarpFrequency = GetFloat(map, "roadWarpFrequency", dto.RoadWarpFrequency);
            dto.GenerateDefaultRoadLoop = GetBool(map, "generateDefaultRoadLoop", dto.GenerateDefaultRoadLoop);
            dto.RoadTile = GetStr(map, "roadTile", dto.RoadTile);
            dto.RoadEdgeTile = GetStr(map, "roadEdgeTile", dto.RoadEdgeTile);
            dto.BridgeMinSpacingChunks = GetFloat(map, "bridgeMinSpacingChunks", dto.BridgeMinSpacingChunks);
            dto.BridgesOnlyOnRoadsOrMarkers = GetBool(map, "bridgesOnlyOnRoadsOrMarkers", dto.BridgesOnlyOnRoadsOrMarkers);
            dto.BridgeAvgSpacingChunks = GetFloat(map, "bridgeAvgSpacingChunks", dto.BridgeAvgSpacingChunks);
            dto.BridgeMaxSpacingChunks = GetFloat(map, "bridgeMaxSpacingChunks", dto.BridgeMaxSpacingChunks);
            dto.BridgeMaxSpanTiles = GetFloat(map, "bridgeMaxSpanTiles", dto.BridgeMaxSpanTiles);
            dto.BridgeCurvatureTiles = GetFloat(map, "bridgeCurvatureTiles", dto.BridgeCurvatureTiles);
            dto.StoneBridgeChance = GetFloat(map, "stoneBridgeChance", dto.StoneBridgeChance);
            dto.WoodBridgeTile = GetStr(map, "woodBridgeTile", dto.WoodBridgeTile);
            dto.WoodBridgeRailing = GetStr(map, "woodBridgeRailing", dto.WoodBridgeRailing);
            dto.WoodBridgeOuterCornerRailing = GetStr(map, "woodBridgeOuterCornerRailing", dto.WoodBridgeOuterCornerRailing);
            dto.WoodBridgeCornerRailing = GetStr(map, "woodBridgeCornerRailing", dto.WoodBridgeCornerRailing);
            dto.StoneBridgeTile = GetStr(map, "stoneBridgeTile", dto.StoneBridgeTile);
            dto.StoneBridgeRailing = GetStr(map, "stoneBridgeRailing", dto.StoneBridgeRailing);
            dto.StoneBridgeOuterCornerRailing = GetStr(map, "stoneBridgeOuterCornerRailing", dto.StoneBridgeOuterCornerRailing);
            dto.StoneBridgeCornerRailing = GetStr(map, "stoneBridgeCornerRailing", dto.StoneBridgeCornerRailing);
            dto.BridgeRailingUnderlayEntity = GetStr(map, "bridgeRailingUnderlayEntity", dto.BridgeRailingUnderlayEntity);
            dto.BridgeWaterEdgeTile = GetStr(map, "bridgeWaterEdgeTile", dto.BridgeWaterEdgeTile);

            dto.ContinentMaskPath = GetNullableStr(map, "continentMaskPath");
            dto.ContinentMaskThreshold = GetFloat(map, "continentMaskThreshold", dto.ContinentMaskThreshold);
            dto.ContinentMaskEdgeWarp = GetFloat(map, "continentMaskEdgeWarp", dto.ContinentMaskEdgeWarp);
            dto.HeightmapPath = GetNullableStr(map, "heightmapPath");
            dto.HeightmapBlend = GetFloat(map, "heightmapBlend", dto.HeightmapBlend);
            dto.BiomeMapPath = GetNullableStr(map, "biomeMapPath");
            dto.BiomeMapEnabled = GetBool(map, "biomeMapEnabled", dto.BiomeMapEnabled);
            dto.RiverMaskPath = GetNullableStr(map, "riverMaskPath");
            dto.RiverMaskThreshold = GetFloat(map, "riverMaskThreshold", dto.RiverMaskThreshold);
            dto.RiverMaskEnabled = GetBool(map, "riverMaskEnabled", dto.RiverMaskEnabled);
            dto.RoadMaskPath = GetNullableStr(map, "roadMaskPath");
            dto.RoadMaskThreshold = GetFloat(map, "roadMaskThreshold", dto.RoadMaskThreshold);
            dto.RoadMaskEnabled = GetBool(map, "roadMaskEnabled", dto.RoadMaskEnabled);
            dto.PaintedRoadAutoBridges = GetBool(map, "paintedRoadAutoBridges", dto.PaintedRoadAutoBridges);

            dto.EnableFeatures = GetBool(map, "enableFeatures", dto.EnableFeatures);

            if (TryGetMap(map, "biomes", out var biomesMap))
            {
                dto.Biomes.Clear();
                foreach (var kv in biomesMap.Children)
                {
                    if (kv.Key is YamlScalarNode ks && kv.Value is YamlScalarNode vs &&
                        !string.IsNullOrEmpty(ks.Value) && !string.IsNullOrEmpty(vs.Value))
                    {
                        dto.Biomes[ks.Value] = vs.Value;
                    }
                }
            }

            if (TryGetSeq(map, "fixedPois", out var fpSeq))
            {
                foreach (var item in fpSeq.Children)
                {
                    if (item is not YamlMappingNode fm)
                        continue;
                    var pos = ParseVec2(GetStr(fm, "position", "0, 0"));
                    dto.FixedPois.Add(new FixedPoiDto
                    {
                        Preset = GetStr(fm, "preset"),
                        X = pos.X,
                        Y = pos.Y,
                        RotationDegrees = GetFloat(fm, "rotationDegrees", 0f)
                    });
                }
            }

            if (TryGetSeq(map, "randomPois", out var rpSeq))
            {
                foreach (var item in rpSeq.Children)
                {
                    if (item is not YamlMappingNode rm)
                        continue;
                    dto.RandomPois.Add(new RandomPoiDto
                    {
                        Preset = GetStr(rm, "preset"),
                        Count = GetInt(rm, "count", 1),
                        MinDistanceFromOrigin = GetFloat(rm, "minDistanceFromOrigin", 0f),
                        MaxDistanceFromOrigin = GetFloat(rm, "maxDistanceFromOrigin", 0f),
                        MaxAttemptsPerPoi = GetInt(rm, "maxAttemptsPerPoi", 80)
                    });
                }
            }

            if (TryGetSeq(map, "staticZones", out var szSeq))
            {
                foreach (var item in szSeq.Children)
                {
                    if (item is not YamlMappingNode zm)
                        continue;
                    dto.StaticZones.Add(new WorldZoneDto
                    {
                        Id = GetStr(zm, "id"),
                        Name = GetStr(zm, "name"),
                        Shape = GetStr(zm, "shape", "Rect"),
                        MinX = GetFloat(zm, "minX", 0f),
                        MinY = GetFloat(zm, "minY", 0f),
                        MaxX = GetFloat(zm, "maxX", 0f),
                        MaxY = GetFloat(zm, "maxY", 0f),
                        RegisterHub = GetBool(zm, "registerHub", true)
                    });
                }
            }

            if (TryGetSeq(map, "riverExclusionZones", out var ezSeq))
            {
                foreach (var item in ezSeq.Children)
                {
                    if (item is not YamlMappingNode zm)
                        continue;
                    dto.RiverExclusionZones.Add(new WorldZoneDto
                    {
                        Name = GetStr(zm, "name"),
                        Shape = GetStr(zm, "shape", "Rect"),
                        MinX = GetFloat(zm, "minX", 0f),
                        MinY = GetFloat(zm, "minY", 0f),
                        MaxX = GetFloat(zm, "maxX", 0f),
                        MaxY = GetFloat(zm, "maxY", 0f),
                        RegisterHub = false
                    });
                }
            }

            if (TryGetSeq(map, "roadTargetPoints", out var rtSeq))
            {
                foreach (var item in rtSeq.Children)
                {
                    if (item is not YamlMappingNode tm)
                        continue;
                    dto.RoadTargetPoints.Add(new RoadTargetDto
                    {
                        Id = GetStr(tm, "id"),
                        Name = GetStr(tm, "name"),
                        X = GetFloat(tm, "x", 0f),
                        Y = GetFloat(tm, "y", 0f)
                    });
                }
            }

            if (TryGetSeq(map, "roadLinks", out var rlSeq))
            {
                foreach (var item in rlSeq.Children)
                {
                    if (item is not YamlMappingNode lm)
                        continue;
                    dto.RoadLinks.Add(new RoadLinkDto { From = GetStr(lm, "from"), To = GetStr(lm, "to") });
                }
            }

            if (TryGetSeq(map, "blockedRoadLinks", out var blSeq))
            {
                foreach (var item in blSeq.Children)
                {
                    if (item is not YamlMappingNode lm)
                        continue;
                    dto.BlockedRoadLinks.Add(new RoadLinkDto { From = GetStr(lm, "from"), To = GetStr(lm, "to") });
                }
            }

            if (TryGetSeq(map, "bridgePoints", out var bpSeq))
            {
                foreach (var item in bpSeq.Children)
                {
                    if (item is not YamlMappingNode bm)
                        continue;
                    dto.BridgePoints.Add(new BridgePointDto
                    {
                        Name = GetStr(bm, "name"),
                        X = GetFloat(bm, "x", 0f),
                        Y = GetFloat(bm, "y", 0f),
                        Kind = GetStr(bm, "kind", "Auto")
                    });
                }
            }

            if (TryGetSeq(map, "coverageZones", out var czSeq))
            {
                foreach (var item in czSeq.Children)
                {
                    if (item is not YamlMappingNode cm)
                        continue;
                    dto.CoverageZones.Add(new CoverageZoneDto
                    {
                        Id = GetStr(cm, "id"),
                        Name = GetStr(cm, "name"),
                        PrototypeId = GetStr(cm, "prototypeId"),
                        Radius = GetFloat(cm, "radius", 16f),
                        OverlapFactor = GetFloat(cm, "overlapFactor", 0.92f),
                        Shape = GetStr(cm, "shape", "Rect"),
                        MinX = GetFloat(cm, "minX", 0f),
                        MinY = GetFloat(cm, "minY", 0f),
                        MaxX = GetFloat(cm, "maxX", 0f),
                        MaxY = GetFloat(cm, "maxY", 0f),
                        AvoidWater = GetBool(cm, "avoidWater", false)
                    });
                }
            }

            if (TryGetSeq(map, "ambientLayers", out var alSeq))
            {
                foreach (var item in alSeq.Children)
                {
                    if (item is not YamlMappingNode am)
                        continue;
                    var layerDto = new AmbientLayerDto
                    {
                        Id = GetStr(am, "id"),
                        Name = GetStr(am, "name"),
                        PrototypeId = GetStr(am, "prototypeId"),
                        Radius = GetFloat(am, "radius", 16f),
                        OverlapFactor = GetFloat(am, "overlapFactor", 0.92f),
                        MaskPath = GetNullableStr(am, "maskPath"),
                        Threshold = GetFloat(am, "threshold", 0.5f),
                        ColorHex = GetStr(am, "colorHex", "#5be39d"),
                        Enabled = GetBool(am, "enabled", true),
                        AvoidWater = GetBool(am, "avoidWater", false),
                        ExclusiveGroup = GetStr(am, "exclusiveGroup"),
                        Priority = GetInt(am, "priority", 0)
                    };
                    if (TryGetSeq(am, "disabledEmitters", out var deSeq))
                    {
                        foreach (var dn in deSeq.Children)
                        {
                            if (dn is not YamlMappingNode dm)
                                continue;
                            layerDto.DisabledEmitters.Add(new TileCoordDto
                            {
                                X = GetInt(dm, "x", 0),
                                Y = GetInt(dm, "y", 0)
                            });
                        }
                    }
                    dto.AmbientLayers.Add(layerDto);
                }
            }

            if (TryGetSeq(map, "spawnCurves", out var scSeq))
            {
                foreach (var item in scSeq.Children)
                {
                    if (item is not YamlMappingNode sm)
                        continue;
                    var scDto = new SpawnCurveDto
                    {
                        Id = GetStr(sm, "id"),
                        Name = GetStr(sm, "name"),
                        Kind = GetStr(sm, "kind", "Spawn"),
                        PrototypeId = GetStr(sm, "prototypeId"),
                        Spacing = GetFloat(sm, "spacing", 4f),
                        SpacingJitter = GetFloat(sm, "spacingJitter", 0f),
                        LateralOffset = GetFloat(sm, "lateralOffset", 0f),
                        LateralSpread = GetFloat(sm, "lateralSpread", 0f),
                        Closed = GetBool(sm, "closed", false),
                        AlignToTangent = false,
                        RotationOffsetDegrees = 0f,
                        Enabled = GetBool(sm, "enabled", true),
                        AvoidWater = GetBool(sm, "avoidWater", false),
                        BlocksSpawn = GetBool(sm, "blocksSpawn", false),
                        ColorHex = GetStr(sm, "colorHex", "#ff9f43")
                    };
                    if (TryGetSeq(sm, "variants", out var varSeq))
                    {
                        foreach (var vn in varSeq.Children)
                        {
                            if (vn is not YamlMappingNode vm)
                                continue;
                            scDto.Variants.Add(new SpawnCurveVariantDto
                            {
                                PrototypeId = GetStr(vm, "prototypeId"),
                                Weight = GetFloat(vm, "weight", 1f)
                            });
                        }
                    }
                    if (TryGetSeq(sm, "nodes", out var ndSeq))
                    {
                        foreach (var nn in ndSeq.Children)
                        {
                            if (nn is not YamlMappingNode nm)
                                continue;
                            scDto.Nodes.Add(new CurveNodeDto
                            {
                                X = GetFloat(nm, "x", 0f),
                                Y = GetFloat(nm, "y", 0f),
                                InDx = GetFloat(nm, "inDx", 0f),
                                InDy = GetFloat(nm, "inDy", 0f),
                                OutDx = GetFloat(nm, "outDx", 0f),
                                OutDy = GetFloat(nm, "outDy", 0f),
                                Smooth = GetBool(nm, "smooth", true)
                            });
                        }
                    }
                    dto.SpawnCurves.Add(scDto);
                }
            }

            break;
        }

        return dto;
    }

    private List<BiomeDto> LoadBiomes()
    {
        var list = new List<BiomeDto>();
        var root = LoadRootSequence(BiomesPath);
        if (root == null)
            return list;

        foreach (var node in root.Children)
        {
            if (node is not YamlMappingNode map)
                continue;
            if (!string.Equals(GetStr(map, "type"), "medievalWorldGenBiome", StringComparison.Ordinal))
                continue;

            var b = new BiomeDto
            {
                Id = GetStr(map, "id"),
                Tile = GetStr(map, "tile", "FloorPlanetGrass"),
                VariantTile = GetNullableStr(map, "variantTile"),
                VariantChance = GetFloat(map, "variantChance", 0.35f),
                WaterEntity = GetNullableStr(map, "waterEntity"),
                DeepWaterTile = GetNullableStr(map, "deepWaterTile"),
                DeepWaterEntity = GetNullableStr(map, "deepWaterEntity"),
                IsWater = GetBool(map, "isWater", false),
                TemperatureBand = GetStr(map, "temperatureBand", "Normal")
            };

            if (TryGetMap(map, "beachLayers", out var bl))
            {
                b.BeachLayers = new BeachLayersDto
                {
                    ShallowRiverTile = GetStr(bl, "shallowRiverTile", "FloorDesert"),
                    ShallowRiverEntity = GetNullableStr(bl, "shallowRiverEntity"),
                    DeepWaterTile = GetStr(bl, "deepWaterTile", "InvisibleFloorSpace"),
                    DeepWaterEntity = GetNullableStr(bl, "deepWaterEntity"),
                    ShallowsWaterTile = GetStr(bl, "shallowsWaterTile", "InvisibleFloorSpace"),
                    ShallowsWaterEntity = GetNullableStr(bl, "shallowsWaterEntity"),
                    ShallowsEmptyTile = GetStr(bl, "shallowsEmptyTile", "InvisibleFloorSpace"),
                    ShallowsEmptyEntity = GetNullableStr(bl, "shallowsEmptyEntity")
                };
            }

            if (TryGetSeq(map, "tileVariants", out var tvSeq))
            {
                foreach (var vNode in tvSeq.Children)
                {
                    if (vNode is not YamlMappingNode vm)
                        continue;
                    var tile = GetStr(vm, "tile");
                    if (string.IsNullOrWhiteSpace(tile))
                        continue;
                    b.TileVariants.Add(new BiomeTileVariantDto
                    {
                        Tile = tile,
                        Chance = GetFloat(vm, "chance", 0.25f)
                    });
                }
            }

            if (TryGetSeq(map, "features", out var featSeq))
            {
                foreach (var fNode in featSeq.Children)
                {
                    if (fNode is not YamlMappingNode fm)
                        continue;

                    var f = new BiomeFeatureDto
                    {
                        Id = GetStr(fm, "id"),
                        Chance = GetFloat(fm, "chance", 0.05f),
                        CellSize = GetInt(fm, "cellSize", 3),
                        BlocksSpawn = GetBool(fm, "blocksSpawn", true),
                        RandomRotation = GetBool(fm, "randomRotation", true),
                        Salt = GetInt(fm, "salt", 1)
                    };

                    if (TryGetSeq(fm, "prototypes", out var protSeq))
                    {
                        foreach (var pn in protSeq.Children)
                        {
                            if (pn is YamlScalarNode ps && !string.IsNullOrWhiteSpace(ps.Value))
                                f.Prototypes.Add(ps.Value);
                        }
                    }
                    b.Features.Add(f);
                }
            }

            list.Add(b);
        }

        return list;
    }

    private List<PoiPresetDto> LoadPoiPresets()
    {
        var list = new List<PoiPresetDto>();
        var root = LoadRootSequence(PoiPresetsPath);
        if (root == null)
            return list;

        foreach (var node in root.Children)
        {
            if (node is not YamlMappingNode map)
                continue;
            if (!string.Equals(GetStr(map, "type"), "medievalPoiPreset", StringComparison.Ordinal))
                continue;

            var p = new PoiPresetDto
            {
                Id = GetStr(map, "id"),
                MapPath = GetStr(map, "mapPath"),
                MarkAsStatic = GetBool(map, "markAsStatic", true),
                RegisterAsRoadHub = GetBool(map, "registerAsRoadHub", true),
                RiverExclusionPadding = GetFloat(map, "riverExclusionPadding", 12f),
                AllowWater = GetBool(map, "allowWater", false),
                AllowRandomRotation = GetBool(map, "allowRandomRotation", true),
                MinSpacing = GetFloat(map, "minSpacing", 48f),
                FootprintRadius = GetFloat(map, "footprintRadius", 16f)
            };

            if (TryGetSeq(map, "roadGateOffsets", out var gates))
            {
                foreach (var gn in gates.Children)
                {
                    if (gn is YamlScalarNode gs && !string.IsNullOrWhiteSpace(gs.Value))
                    {
                        var v = ParseVec2(gs.Value);
                        p.RoadGateOffsets.Add(new Vec2Dto(v.X, v.Y));
                    }
                }
            }

            if (TryGetSeq(map, "allowedBiomes", out var ab))
            {
                foreach (var bn in ab.Children)
                {
                    if (bn is YamlScalarNode bs && !string.IsNullOrWhiteSpace(bs.Value))
                        p.AllowedBiomes.Add(bs.Value);
                }
            }

            list.Add(p);
        }

        return list;
    }

    #endregion

    #region Clean SS14 YAML Serialization

    private static string SerializeConfigYaml(WorldGenConfigDto c)
    {
        var sb = new System.Text.StringBuilder();
        sb.AppendLine("# Saved by SPWorldGen (linked to MedievalWorldGenerator.cs)");
        sb.AppendLine("- type: medievalWorldGenConfig");
        sb.AppendLine($"  id: {YamlScalar(c.Id)}");
        sb.AppendLine();
        sb.AppendLine("  # Strict outer continent radius (orange debug ring).");
        sb.AppendLine($"  islandRadius: {Fmt(c.IslandRadius)}");
        sb.AppendLine($"  islandCoastWidth: {Fmt(c.IslandCoastWidth)}");
        sb.AppendLine($"  continentEllipticity: {Fmt(c.ContinentEllipticity)}");
        sb.AppendLine($"  continentPeninsulaStrength: {Fmt(c.ContinentPeninsulaStrength)}");
        sb.AppendLine($"  continentBayDepth: {Fmt(c.ContinentBayDepth)}");
        sb.AppendLine($"  continentDetailAmplitude: {Fmt(c.ContinentDetailAmplitude)}");
        sb.AppendLine($"  islandWarpAmplitude: {Fmt(c.IslandWarpAmplitude)}");
        sb.AppendLine($"  islandWarpFrequency: {Fmt(c.IslandWarpFrequency)}");
        sb.AppendLine($"  coastBandNoiseFrequency: {Fmt(c.CoastBandNoiseFrequency)}");
        sb.AppendLine();
        sb.AppendLine("  # Exact layered continent coastline transition (in tiles):");
        sb.AppendLine($"  beachMinTiles: {c.BeachMinTiles}");
        sb.AppendLine($"  beachMaxTiles: {c.BeachMaxTiles}");
        sb.AppendLine($"  coastSandWaterMinTiles: {c.CoastSandWaterMinTiles}");
        sb.AppendLine($"  coastSandWaterMaxTiles: {c.CoastSandWaterMaxTiles}");
        sb.AppendLine($"  coastDeepSeabedTiles: {c.CoastDeepSeabedTiles}");
        sb.AppendLine($"  coastShallowsWaterTiles: {c.CoastShallowsWaterTiles}");
        sb.AppendLine($"  coastShallowsEmptyTiles: {c.CoastShallowsEmptyTiles}");
        sb.AppendLine();
        sb.AppendLine("  # Water obstacles (rivers & painted lakes) beach & depth transition:");
        sb.AppendLine($"  riverBeachMinTiles: {c.RiverBeachMinTiles}");
        sb.AppendLine($"  riverBeachMaxTiles: {c.RiverBeachMaxTiles}");
        sb.AppendLine($"  riverShallowMinTiles: {c.RiverShallowMinTiles}");
        sb.AppendLine($"  riverShallowMaxTiles: {c.RiverShallowMaxTiles}");
        sb.AppendLine();
        sb.AppendLine("  # Biome region size limits & border diffusion:");
        sb.AppendLine($"  biomeMinSizeTiles: {c.BiomeMinSizeTiles}");
        sb.AppendLine($"  biomeMaxSizeTiles: {c.BiomeMaxSizeTiles}");
        sb.AppendLine($"  biomeDiffusionRadiusTiles: {Fmt(c.BiomeDiffusionRadiusTiles)}");
        sb.AppendLine($"  biomeDiffusionStrength: {Fmt(c.BiomeDiffusionStrength)}");
        sb.AppendLine($"  biomeDiffusionNoiseFrequency: {Fmt(c.BiomeDiffusionNoiseFrequency)}");
        sb.AppendLine();
        sb.AppendLine("  # Multi-noise layers & 5 temperature bands:");
        sb.AppendLine($"  continentalFrequency: {Fmt(c.ContinentalFrequency)}");
        sb.AppendLine($"  elevationFrequency: {Fmt(c.ElevationFrequency)}");
        sb.AppendLine($"  elevationOctaves: {c.ElevationOctaves}");
        sb.AppendLine($"  temperatureFrequency: {Fmt(c.TemperatureFrequency)}");
        sb.AppendLine($"  humidityFrequency: {Fmt(c.HumidityFrequency)}");
        sb.AppendLine();
        sb.AppendLine($"  tempVeryColdMax: {Fmt(c.TempVeryColdMax)}");
        sb.AppendLine($"  tempColdMax: {Fmt(c.TempColdMax)}");
        sb.AppendLine($"  tempNormalMax: {Fmt(c.TempNormalMax)}");
        sb.AppendLine($"  tempWarmMax: {Fmt(c.TempWarmMax)}");
        sb.AppendLine();
        sb.AppendLine($"  hillsThreshold: {Fmt(c.HillsThreshold)}");
        sb.AppendLine($"  mountainThreshold: {Fmt(c.MountainThreshold)}");
        sb.AppendLine();
        sb.AppendLine("  # Water obstacles (rivers & painted lakes)");
        sb.AppendLine($"  enableRivers: {BoolStr(c.EnableRivers)}");
        sb.AppendLine($"  enableAuthoredRivers: {BoolStr(c.EnableAuthoredRivers)}");
        sb.AppendLine($"  enableProceduralRiverCapture: {BoolStr(c.EnableProceduralRiverCapture)}");
        sb.AppendLine($"  proceduralRiverCount: {c.ProceduralRiverCount}");
        sb.AppendLine($"  riverMinWidth: {Fmt(c.RiverMinWidth)}");
        sb.AppendLine($"  riverMaxWidth: {Fmt(c.RiverMaxWidth)}");
        sb.AppendLine($"  riverMeanderStrength: {Fmt(c.RiverMeanderStrength)}");
        sb.AppendLine($"  riverStaticChunkPadding: {Fmt(c.RiverStaticChunkPadding)}");
        sb.AppendLine($"  riverFrequency: {Fmt(c.RiverFrequency)}");
        sb.AppendLine($"  riverRidgeThreshold: {Fmt(c.RiverRidgeThreshold)}");
        sb.AppendLine();
        sb.AppendLine("  # Organic MST road network & bridges:");
        sb.AppendLine($"  enableRoads: {BoolStr(c.EnableRoads)}");
        sb.AppendLine($"  enableBridges: {BoolStr(c.EnableBridges)}");
        sb.AppendLine($"  roadWidth: {Fmt(c.RoadWidth)}");
        sb.AppendLine($"  bridgeWidth: {Fmt(c.BridgeWidth)}");
        sb.AppendLine($"  roadWarpAmplitude: {Fmt(c.RoadWarpAmplitude)}");
        sb.AppendLine($"  roadWarpFrequency: {Fmt(c.RoadWarpFrequency)}");
        sb.AppendLine($"  generateDefaultRoadLoop: {BoolStr(c.GenerateDefaultRoadLoop)}");
        sb.AppendLine($"  roadTile: {YamlScalar(c.RoadTile)}");
        sb.AppendLine($"  roadEdgeTile: {YamlScalar(c.RoadEdgeTile)}");
        sb.AppendLine($"  bridgesOnlyOnRoadsOrMarkers: {BoolStr(c.BridgesOnlyOnRoadsOrMarkers)}");
        sb.AppendLine($"  bridgeMinSpacingChunks: {Fmt(c.BridgeMinSpacingChunks)}");
        sb.AppendLine($"  bridgeAvgSpacingChunks: {Fmt(c.BridgeAvgSpacingChunks)}");
        sb.AppendLine($"  bridgeMaxSpacingChunks: {Fmt(c.BridgeMaxSpacingChunks)}");
        sb.AppendLine($"  bridgeMaxSpanTiles: {Fmt(c.BridgeMaxSpanTiles)}");
        sb.AppendLine($"  bridgeCurvatureTiles: {Fmt(c.BridgeCurvatureTiles)}");
        sb.AppendLine($"  stoneBridgeChance: {Fmt(c.StoneBridgeChance)}");
        sb.AppendLine($"  woodBridgeTile: {YamlScalar(c.WoodBridgeTile)}");
        sb.AppendLine($"  woodBridgeRailing: {YamlScalar(c.WoodBridgeRailing)}");
        sb.AppendLine($"  woodBridgeOuterCornerRailing: {YamlScalar(c.WoodBridgeOuterCornerRailing)}");
        sb.AppendLine($"  woodBridgeCornerRailing: {YamlScalar(c.WoodBridgeCornerRailing)}");
        sb.AppendLine($"  stoneBridgeTile: {YamlScalar(c.StoneBridgeTile)}");
        sb.AppendLine($"  stoneBridgeRailing: {YamlScalar(c.StoneBridgeRailing)}");
        sb.AppendLine($"  stoneBridgeOuterCornerRailing: {YamlScalar(c.StoneBridgeOuterCornerRailing)}");
        sb.AppendLine($"  stoneBridgeCornerRailing: {YamlScalar(c.StoneBridgeCornerRailing)}");
        sb.AppendLine($"  bridgeRailingUnderlayEntity: {YamlScalar(c.BridgeRailingUnderlayEntity)}");
        sb.AppendLine($"  bridgeWaterEdgeTile: {YamlScalar(c.BridgeWaterEdgeTile)}");
        sb.AppendLine();
        sb.AppendLine("  # Manual image maps (optional PNG layers shared with SPWorldGen):");
        if (!string.IsNullOrWhiteSpace(c.ContinentMaskPath))
            sb.AppendLine($"  continentMaskPath: {YamlScalar(c.ContinentMaskPath)}");
        sb.AppendLine($"  continentMaskThreshold: {Fmt(c.ContinentMaskThreshold)}");
        sb.AppendLine($"  continentMaskEdgeWarp: {Fmt(c.ContinentMaskEdgeWarp)}");
        if (!string.IsNullOrWhiteSpace(c.HeightmapPath))
            sb.AppendLine($"  heightmapPath: {YamlScalar(c.HeightmapPath)}");
        sb.AppendLine($"  heightmapBlend: {Fmt(c.HeightmapBlend)}");
        if (!string.IsNullOrWhiteSpace(c.BiomeMapPath))
            sb.AppendLine($"  biomeMapPath: {YamlScalar(c.BiomeMapPath)}");
        sb.AppendLine($"  biomeMapEnabled: {BoolStr(c.BiomeMapEnabled)}");
        if (!string.IsNullOrWhiteSpace(c.RiverMaskPath))
            sb.AppendLine($"  riverMaskPath: {YamlScalar(c.RiverMaskPath)}");
        sb.AppendLine($"  riverMaskThreshold: {Fmt(c.RiverMaskThreshold)}");
        sb.AppendLine($"  riverMaskEnabled: {BoolStr(c.RiverMaskEnabled)}");
        if (!string.IsNullOrWhiteSpace(c.RoadMaskPath))
            sb.AppendLine($"  roadMaskPath: {YamlScalar(c.RoadMaskPath)}");
        sb.AppendLine($"  roadMaskThreshold: {Fmt(c.RoadMaskThreshold)}");
        sb.AppendLine($"  roadMaskEnabled: {BoolStr(c.RoadMaskEnabled)}");
        sb.AppendLine($"  paintedRoadAutoBridges: {BoolStr(c.PaintedRoadAutoBridges)}");
        sb.AppendLine();
        sb.AppendLine("  # Per-biome YAML definitions:");
        sb.AppendLine($"  enableFeatures: {BoolStr(c.EnableFeatures)}");
        sb.AppendLine("  biomes:");
        foreach (var kv in c.Biomes)
        {
            if (!string.IsNullOrWhiteSpace(kv.Key) && !string.IsNullOrWhiteSpace(kv.Value))
                sb.AppendLine($"    {kv.Key}: {YamlScalar(kv.Value)}");
        }
        sb.AppendLine();
        if (c.FixedPois.Count == 0)
        {
            sb.AppendLine("  fixedPois: []");
        }
        else
        {
            sb.AppendLine("  fixedPois:");
            foreach (var fp in c.FixedPois)
            {
                sb.AppendLine($"  - preset: {YamlScalar(fp.Preset)}");
                sb.AppendLine($"    position: {Fmt(fp.X)}, {Fmt(fp.Y)}");
                sb.AppendLine($"    rotationDegrees: {Fmt(fp.RotationDegrees)}");
            }
        }

        if (c.RandomPois.Count == 0)
        {
            sb.AppendLine("  randomPois: []");
        }
        else
        {
            sb.AppendLine("  randomPois:");
            foreach (var rp in c.RandomPois)
            {
                sb.AppendLine($"  - preset: {YamlScalar(rp.Preset)}");
                sb.AppendLine($"    count: {rp.Count}");
                sb.AppendLine($"    minDistanceFromOrigin: {Fmt(rp.MinDistanceFromOrigin)}");
                sb.AppendLine($"    maxDistanceFromOrigin: {Fmt(rp.MaxDistanceFromOrigin)}");
                sb.AppendLine($"    maxAttemptsPerPoi: {rp.MaxAttemptsPerPoi}");
            }
        }

        sb.AppendLine();
        if (c.StaticZones.Count == 0)
        {
            sb.AppendLine("  staticZones: []");
        }
        else
        {
            sb.AppendLine("  staticZones:");
            foreach (var sz in c.StaticZones)
            {
                if (!string.IsNullOrWhiteSpace(sz.Id))
                {
                    sb.AppendLine($"  - id: {YamlScalar(sz.Id)}");
                    sb.AppendLine($"    name: {YamlScalar(sz.Name)}");
                }
                else
                {
                    sb.AppendLine($"  - name: {YamlScalar(sz.Name)}");
                }
                sb.AppendLine($"    shape: {YamlScalar(string.Equals(sz.Shape, "Ellipse", StringComparison.OrdinalIgnoreCase) ? "Ellipse" : "Rect")}");
                sb.AppendLine($"    minX: {Fmt(MathF.Min(sz.MinX, sz.MaxX))}");
                sb.AppendLine($"    minY: {Fmt(MathF.Min(sz.MinY, sz.MaxY))}");
                sb.AppendLine($"    maxX: {Fmt(MathF.Max(sz.MinX, sz.MaxX))}");
                sb.AppendLine($"    maxY: {Fmt(MathF.Max(sz.MinY, sz.MaxY))}");
                sb.AppendLine($"    registerHub: {BoolStr(sz.RegisterHub)}");
            }
        }

        if (c.RiverExclusionZones.Count == 0)
        {
            sb.AppendLine("  riverExclusionZones: []");
        }
        else
        {
            sb.AppendLine("  riverExclusionZones:");
            foreach (var ez in c.RiverExclusionZones)
            {
                sb.AppendLine($"  - name: {YamlScalar(ez.Name)}");
                sb.AppendLine($"    shape: {YamlScalar(string.Equals(ez.Shape, "Ellipse", StringComparison.OrdinalIgnoreCase) ? "Ellipse" : "Rect")}");
                sb.AppendLine($"    minX: {Fmt(MathF.Min(ez.MinX, ez.MaxX))}");
                sb.AppendLine($"    minY: {Fmt(MathF.Min(ez.MinY, ez.MaxY))}");
                sb.AppendLine($"    maxX: {Fmt(MathF.Max(ez.MinX, ez.MaxX))}");
                sb.AppendLine($"    maxY: {Fmt(MathF.Max(ez.MinY, ez.MaxY))}");
            }
        }

        if (c.RoadTargetPoints.Count == 0)
        {
            sb.AppendLine("  roadTargetPoints: []");
        }
        else
        {
            sb.AppendLine("  roadTargetPoints:");
            foreach (var rt in c.RoadTargetPoints)
            {
                if (!string.IsNullOrWhiteSpace(rt.Id))
                {
                    sb.AppendLine($"  - id: {YamlScalar(rt.Id)}");
                    sb.AppendLine($"    name: {YamlScalar(rt.Name)}");
                }
                else
                {
                    sb.AppendLine($"  - name: {YamlScalar(rt.Name)}");
                }
                sb.AppendLine($"    x: {Fmt(rt.X)}");
                sb.AppendLine($"    y: {Fmt(rt.Y)}");
            }
        }

        if (c.RoadLinks.Count == 0)
        {
            sb.AppendLine("  roadLinks: []");
        }
        else
        {
            sb.AppendLine("  roadLinks:");
            foreach (var rl in c.RoadLinks)
            {
                sb.AppendLine($"  - from: {YamlScalar(rl.From)}");
                sb.AppendLine($"    to: {YamlScalar(rl.To)}");
            }
        }

        if (c.BlockedRoadLinks.Count == 0)
        {
            sb.AppendLine("  blockedRoadLinks: []");
        }
        else
        {
            sb.AppendLine("  blockedRoadLinks:");
            foreach (var bl in c.BlockedRoadLinks)
            {
                sb.AppendLine($"  - from: {YamlScalar(bl.From)}");
                sb.AppendLine($"    to: {YamlScalar(bl.To)}");
            }
        }

        if (c.BridgePoints.Count == 0)
        {
            sb.AppendLine("  bridgePoints: []");
        }
        else
        {
            sb.AppendLine("  bridgePoints:");
            foreach (var bp in c.BridgePoints)
            {
                sb.AppendLine($"  - name: {YamlScalar(bp.Name)}");
                sb.AppendLine($"    x: {Fmt(bp.X)}");
                sb.AppendLine($"    y: {Fmt(bp.Y)}");
                sb.AppendLine($"    kind: {YamlScalar(string.IsNullOrWhiteSpace(bp.Kind) ? "Auto" : bp.Kind)}");
            }
        }

        if (c.CoverageZones.Count == 0)
        {
            sb.AppendLine("  coverageZones: []");
        }
        else
        {
            sb.AppendLine("  coverageZones:");
            foreach (var cz in c.CoverageZones)
            {
                if (!string.IsNullOrWhiteSpace(cz.Id))
                {
                    sb.AppendLine($"  - id: {YamlScalar(cz.Id)}");
                    sb.AppendLine($"    name: {YamlScalar(cz.Name)}");
                }
                else
                {
                    sb.AppendLine($"  - name: {YamlScalar(cz.Name)}");
                }
                sb.AppendLine($"    prototypeId: {YamlScalar(cz.PrototypeId)}");
                sb.AppendLine($"    radius: {Fmt(cz.Radius)}");
                sb.AppendLine($"    overlapFactor: {Fmt(cz.OverlapFactor)}");
                sb.AppendLine($"    shape: {YamlScalar(string.Equals(cz.Shape, "Ellipse", StringComparison.OrdinalIgnoreCase) ? "Ellipse" : "Rect")}");
                sb.AppendLine($"    minX: {Fmt(MathF.Min(cz.MinX, cz.MaxX))}");
                sb.AppendLine($"    minY: {Fmt(MathF.Min(cz.MinY, cz.MaxY))}");
                sb.AppendLine($"    maxX: {Fmt(MathF.Max(cz.MinX, cz.MaxX))}");
                sb.AppendLine($"    maxY: {Fmt(MathF.Max(cz.MinY, cz.MaxY))}");
                sb.AppendLine($"    avoidWater: {BoolStr(cz.AvoidWater)}");
            }
        }

        if (c.AmbientLayers.Count == 0)
        {
            sb.AppendLine("  ambientLayers: []");
        }
        else
        {
            sb.AppendLine("  ambientLayers:");
            foreach (var al in c.AmbientLayers)
            {
                sb.AppendLine($"  - id: {YamlScalar(al.Id)}");
                sb.AppendLine($"    name: {YamlScalar(al.Name)}");
                sb.AppendLine($"    prototypeId: {YamlScalar(al.PrototypeId)}");
                sb.AppendLine($"    radius: {Fmt(al.Radius)}");
                sb.AppendLine($"    overlapFactor: {Fmt(al.OverlapFactor)}");
                if (!string.IsNullOrWhiteSpace(al.MaskPath))
                    sb.AppendLine($"    maskPath: {YamlScalar(al.MaskPath)}");
                sb.AppendLine($"    threshold: {Fmt(al.Threshold)}");
                sb.AppendLine($"    colorHex: {YamlScalar(string.IsNullOrWhiteSpace(al.ColorHex) ? "#5be39d" : al.ColorHex)}");
                sb.AppendLine($"    enabled: {BoolStr(al.Enabled)}");
                sb.AppendLine($"    avoidWater: {BoolStr(al.AvoidWater)}");
                if (!string.IsNullOrWhiteSpace(al.ExclusiveGroup))
                    sb.AppendLine($"    exclusiveGroup: {YamlScalar(al.ExclusiveGroup)}");
                sb.AppendLine($"    priority: {al.Priority}");
                if (al.DisabledEmitters.Count == 0)
                {
                    sb.AppendLine("    disabledEmitters: []");
                }
                else
                {
                    sb.AppendLine("    disabledEmitters:");
                    foreach (var de in al.DisabledEmitters)
                    {
                        sb.AppendLine($"    - x: {de.X}");
                        sb.AppendLine($"      y: {de.Y}");
                    }
                }
            }
        }

        if (c.SpawnCurves.Count == 0)
        {
            sb.AppendLine("  spawnCurves: []");
        }
        else
        {
            sb.AppendLine("  spawnCurves:");
            foreach (var sc in c.SpawnCurves)
            {
                sb.AppendLine($"  - id: {YamlScalar(sc.Id)}");
                sb.AppendLine($"    name: {YamlScalar(sc.Name)}");
                sb.AppendLine($"    kind: {YamlScalar(string.Equals(sc.Kind, "LocationLine", StringComparison.OrdinalIgnoreCase) ? "LocationLine" : "Spawn")}");
                sb.AppendLine($"    prototypeId: {YamlScalar(sc.PrototypeId)}");
                if (sc.Variants.Count == 0)
                {
                    sb.AppendLine("    variants: []");
                }
                else
                {
                    sb.AppendLine("    variants:");
                    foreach (var v in sc.Variants)
                    {
                        sb.AppendLine($"    - prototypeId: {YamlScalar(v.PrototypeId)}");
                        sb.AppendLine($"      weight: {Fmt(v.Weight)}");
                    }
                }
                sb.AppendLine($"    spacing: {Fmt(sc.Spacing)}");
                sb.AppendLine($"    spacingJitter: {Fmt(sc.SpacingJitter)}");
                sb.AppendLine($"    lateralOffset: {Fmt(sc.LateralOffset)}");
                sb.AppendLine($"    lateralSpread: {Fmt(sc.LateralSpread)}");
                sb.AppendLine($"    closed: {BoolStr(sc.Closed)}");
                sb.AppendLine($"    enabled: {BoolStr(sc.Enabled)}");
                sb.AppendLine($"    avoidWater: {BoolStr(sc.AvoidWater)}");
                sb.AppendLine($"    blocksSpawn: {BoolStr(sc.BlocksSpawn)}");
                sb.AppendLine($"    colorHex: {YamlScalar(string.IsNullOrWhiteSpace(sc.ColorHex) ? "#ff9f43" : sc.ColorHex)}");
                if (sc.Nodes.Count == 0)
                {
                    sb.AppendLine("    nodes: []");
                }
                else
                {
                    sb.AppendLine("    nodes:");
                    foreach (var nd in sc.Nodes)
                    {
                        sb.AppendLine($"    - x: {Fmt(nd.X)}");
                        sb.AppendLine($"      y: {Fmt(nd.Y)}");
                        sb.AppendLine($"      inDx: {Fmt(nd.InDx)}");
                        sb.AppendLine($"      inDy: {Fmt(nd.InDy)}");
                        sb.AppendLine($"      outDx: {Fmt(nd.OutDx)}");
                        sb.AppendLine($"      outDy: {Fmt(nd.OutDy)}");
                        sb.AppendLine($"      smooth: {BoolStr(nd.Smooth)}");
                    }
                }
            }
        }

        return sb.ToString();
    }

    private static string SerializeBiomesYaml(List<BiomeDto> biomes)
    {
        var sb = new System.Text.StringBuilder();
        sb.AppendLine("# Saved by SPWorldGen — per-biome tiles, water overlays, beach layers & spawnable objects.");
        foreach (var b in biomes)
        {
            sb.AppendLine();
            sb.AppendLine("- type: medievalWorldGenBiome");
            sb.AppendLine($"  id: {YamlScalar(b.Id)}");
            sb.AppendLine($"  tile: {YamlScalar(b.Tile)}");
            if (b.TileVariants.Count > 0)
            {
                sb.AppendLine("  tileVariants:");
                foreach (var tv in b.TileVariants)
                {
                    if (string.IsNullOrWhiteSpace(tv.Tile))
                        continue;
                    sb.AppendLine($"  - tile: {YamlScalar(tv.Tile)}");
                    sb.AppendLine($"    chance: {Fmt(tv.Chance)}");
                }
            }
            else if (!string.IsNullOrWhiteSpace(b.VariantTile))
            {
                sb.AppendLine($"  variantTile: {YamlScalar(b.VariantTile)}");
                sb.AppendLine($"  variantChance: {Fmt(b.VariantChance)}");
            }
            if (!string.IsNullOrWhiteSpace(b.WaterEntity))
                sb.AppendLine($"  waterEntity: {YamlScalar(b.WaterEntity)}");
            if (!string.IsNullOrWhiteSpace(b.DeepWaterTile))
                sb.AppendLine($"  deepWaterTile: {YamlScalar(b.DeepWaterTile)}");
            if (!string.IsNullOrWhiteSpace(b.DeepWaterEntity))
                sb.AppendLine($"  deepWaterEntity: {YamlScalar(b.DeepWaterEntity)}");
            if (b.IsWater)
                sb.AppendLine("  isWater: true");
            sb.AppendLine($"  temperatureBand: {b.TemperatureBand}");

            if (b.BeachLayers != null)
            {
                var bl = b.BeachLayers;
                sb.AppendLine("  beachLayers:");
                sb.AppendLine($"    shallowRiverTile: {YamlScalar(bl.ShallowRiverTile)}");
                if (!string.IsNullOrWhiteSpace(bl.ShallowRiverEntity))
                    sb.AppendLine($"    shallowRiverEntity: {YamlScalar(bl.ShallowRiverEntity)}");
                sb.AppendLine($"    deepWaterTile: {YamlScalar(bl.DeepWaterTile)}");
                if (!string.IsNullOrWhiteSpace(bl.DeepWaterEntity))
                    sb.AppendLine($"    deepWaterEntity: {YamlScalar(bl.DeepWaterEntity)}");
                sb.AppendLine($"    shallowsWaterTile: {YamlScalar(bl.ShallowsWaterTile)}");
                if (!string.IsNullOrWhiteSpace(bl.ShallowsWaterEntity))
                    sb.AppendLine($"    shallowsWaterEntity: {YamlScalar(bl.ShallowsWaterEntity)}");
                sb.AppendLine($"    shallowsEmptyTile: {YamlScalar(bl.ShallowsEmptyTile)}");
                if (!string.IsNullOrWhiteSpace(bl.ShallowsEmptyEntity))
                    sb.AppendLine($"    shallowsEmptyEntity: {YamlScalar(bl.ShallowsEmptyEntity)}");
            }

            if (b.Features.Count == 0)
            {
                sb.AppendLine("  features: []");
            }
            else
            {
                sb.AppendLine("  features:");
                foreach (var f in b.Features)
                {
                    sb.AppendLine($"  - id: {YamlScalar(f.Id)}");
                    if (f.Prototypes.Count == 0)
                    {
                        sb.AppendLine("    prototypes: []");
                    }
                    else
                    {
                        sb.AppendLine("    prototypes:");
                        foreach (var pr in f.Prototypes)
                        {
                            if (!string.IsNullOrWhiteSpace(pr))
                                sb.AppendLine($"    - {YamlScalar(pr)}");
                        }
                    }
                    sb.AppendLine($"    chance: {Fmt(f.Chance)}");
                    sb.AppendLine($"    cellSize: {f.CellSize}");
                    sb.AppendLine($"    blocksSpawn: {BoolStr(f.BlocksSpawn)}");
                    sb.AppendLine($"    randomRotation: {BoolStr(f.RandomRotation)}");
                    sb.AppendLine($"    salt: {f.Salt}");
                }
            }
        }
        return sb.ToString();
    }

    private static string SerializePoiPresetsYaml(List<PoiPresetDto> presets)
    {
        var sb = new System.Text.StringBuilder();
        sb.AppendLine("# Saved by SPWorldGen — POI / structure preset definitions for MedievalWorldGen.");
        if (presets.Count == 0)
        {
            sb.AppendLine("# (Список пуст. Добавьте пресеты через вкладку 'Тест / POI' в SPWorldGen.)");
            sb.AppendLine("#");
            sb.AppendLine("# - type: medievalPoiPreset");
            sb.AppendLine("#   id: MedievalCityExample");
            sb.AppendLine("#   mapPath: /Maps/Imperial/Medieval/Cities/city_example.yml");
            sb.AppendLine("#   markAsStatic: true");
            sb.AppendLine("#   registerAsRoadHub: true");
            sb.AppendLine("#   roadGateOffsets:");
            sb.AppendLine("#   - 0, 150");
            sb.AppendLine("#   riverExclusionPadding: 16");
            sb.AppendLine("#   allowedBiomes: []");
            sb.AppendLine("#   allowWater: false");
            sb.AppendLine("#   allowRandomRotation: false");
            sb.AppendLine("#   minSpacing: 320");
            sb.AppendLine("#   footprintRadius: 150");
            return sb.ToString();
        }

        foreach (var p in presets)
        {
            sb.AppendLine();
            sb.AppendLine("- type: medievalPoiPreset");
            sb.AppendLine($"  id: {YamlScalar(p.Id)}");
            sb.AppendLine($"  mapPath: {YamlScalar(p.MapPath)}");
            sb.AppendLine($"  markAsStatic: {BoolStr(p.MarkAsStatic)}");
            sb.AppendLine($"  registerAsRoadHub: {BoolStr(p.RegisterAsRoadHub)}");
            if (p.RoadGateOffsets.Count == 0)
            {
                sb.AppendLine("  roadGateOffsets: []");
            }
            else
            {
                sb.AppendLine("  roadGateOffsets:");
                foreach (var g in p.RoadGateOffsets)
                    sb.AppendLine($"  - {Fmt(g.X)}, {Fmt(g.Y)}");
            }
            sb.AppendLine($"  riverExclusionPadding: {Fmt(p.RiverExclusionPadding)}");
            if (p.AllowedBiomes.Count == 0)
            {
                sb.AppendLine("  allowedBiomes: []");
            }
            else
            {
                sb.AppendLine("  allowedBiomes:");
                foreach (var ab in p.AllowedBiomes)
                    sb.AppendLine($"  - {ab}");
            }
            sb.AppendLine($"  allowWater: {BoolStr(p.AllowWater)}");
            sb.AppendLine($"  allowRandomRotation: {BoolStr(p.AllowRandomRotation)}");
            sb.AppendLine($"  minSpacing: {Fmt(p.MinSpacing)}");
            sb.AppendLine($"  footprintRadius: {Fmt(p.FootprintRadius)}");
        }
        return sb.ToString();
    }

    #endregion

    #region Helpers

    private static string BoolStr(bool v) => v ? "true" : "false";

    private static string Fmt(float v) => v.ToString("0.######", CultureInfo.InvariantCulture);

    private static string YamlScalar(string? s)
    {
        if (string.IsNullOrEmpty(s))
            return "\"\"";
        var trimmed = s.Trim();
        var needsQuotes = trimmed.Contains(':') || trimmed.Contains('#') || trimmed.Contains(',') ||
                          trimmed.Contains('[') || trimmed.Contains(']') || trimmed.Contains('{') ||
                          trimmed.Contains('}') || trimmed.StartsWith('-') || trimmed.StartsWith('"') ||
                          trimmed.StartsWith('\'') || trimmed.Contains('\n');
        return needsQuotes ? "\"" + trimmed.Replace("\\", "\\\\").Replace("\"", "\\\"") + "\"" : trimmed;
    }

    private static string NullToEmpty(string? s, string fallback) =>
        string.IsNullOrWhiteSpace(s) ? fallback : s.Trim();

    private static string? EmptyToNull(string? s) =>
        string.IsNullOrWhiteSpace(s) ? null : s.Trim();

    private static bool TryGetMap(YamlMappingNode map, string key, out YamlMappingNode value)
    {
        var k = new YamlScalarNode(key);
        if (map.Children.TryGetValue(k, out var n) && n is YamlMappingNode m)
        {
            value = m;
            return true;
        }
        value = default!;
        return false;
    }

    private static bool TryGetSeq(YamlMappingNode map, string key, out YamlSequenceNode value)
    {
        var k = new YamlScalarNode(key);
        if (map.Children.TryGetValue(k, out var n) && n is YamlSequenceNode s)
        {
            value = s;
            return true;
        }
        value = default!;
        return false;
    }

    private static string GetStr(YamlMappingNode map, string key, string fallback = "")
    {
        var k = new YamlScalarNode(key);
        if (map.Children.TryGetValue(k, out var n) && n is YamlScalarNode s && s.Value != null)
            return s.Value;
        return fallback;
    }

    private static string? GetNullableStr(YamlMappingNode map, string key)
    {
        var k = new YamlScalarNode(key);
        if (map.Children.TryGetValue(k, out var n) && n is YamlScalarNode s && !string.IsNullOrWhiteSpace(s.Value))
            return s.Value;
        return null;
    }

    private static bool GetBool(YamlMappingNode map, string key, bool fallback)
    {
        var raw = GetStr(map, key);
        if (bool.TryParse(raw, out var v))
            return v;
        return fallback;
    }

    private static int GetInt(YamlMappingNode map, string key, int fallback)
    {
        var raw = GetStr(map, key);
        if (int.TryParse(raw, NumberStyles.Integer, CultureInfo.InvariantCulture, out var v))
            return v;
        return fallback;
    }

    private static float GetFloat(YamlMappingNode map, string key, float fallback)
    {
        var raw = GetStr(map, key);
        if (float.TryParse(raw, NumberStyles.Float, CultureInfo.InvariantCulture, out var v))
            return v;
        return fallback;
    }

    private static Vector2 ParseVec2(string raw)
    {
        var parts = raw.Split(',', StringSplitOptions.TrimEntries | StringSplitOptions.RemoveEmptyEntries);
        if (parts.Length >= 2 &&
            float.TryParse(parts[0], NumberStyles.Float, CultureInfo.InvariantCulture, out var x) &&
            float.TryParse(parts[1], NumberStyles.Float, CultureInfo.InvariantCulture, out var y))
        {
            return new Vector2(x, y);
        }
        return Vector2.Zero;
    }

    #endregion
}
