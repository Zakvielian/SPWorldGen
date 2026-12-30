using System.Globalization;
using Content.Shared.Imperial.Medieval.WorldGen;
using SixLabors.ImageSharp;
using SixLabors.ImageSharp.PixelFormats;
using SixLabors.ImageSharp.Processing;

namespace SPWorldGen;

public sealed class MapLayerMetaDto
{
    public int Version { get; set; }
    public LayerInfoDto Continent { get; set; } = new();
    public LayerInfoDto Height { get; set; } = new();
    public LayerInfoDto Biome { get; set; } = new();
    public LayerInfoDto River { get; set; } = new();
    public LayerInfoDto Road { get; set; } = new();
    public Dictionary<string, LayerInfoDto> Ambient { get; set; } = new();
}

public sealed class LayerInfoDto
{
    public bool Active { get; set; }
    public int Width { get; set; }
    public int Height { get; set; }
    public string? ResourcePath { get; set; }
}

/// <summary>
/// Manages the live in-memory ContinentMask, Heightmap, and BiomeMap PNG layers in SPWorldGen.
/// Both brush edits on the HTML5 canvas and uploaded PNG files flow through this single store,
/// guaranteeing instant preview via the real MedievalWorldGenerator.cs and clean 1:1 export to SW-public-zak.
/// </summary>
public sealed class MapLayerStore
{
    private readonly object _lock = new();
    private int _version = 1;

    private byte[]? _maskData;
    private int _maskW, _maskH;
    private string? _maskPath;

    private byte[]? _heightData;
    private int _heightW, _heightH;
    private string? _heightPath;

    private byte[]? _biomeData;
    private int _biomeW, _biomeH;
    private string? _biomePath;

    private byte[]? _riverData;
    private int _riverW, _riverH;
    private string? _riverPath;

    private byte[]? _roadData;
    private byte[]? _roadTypeData;
    private int _roadW, _roadH;
    private string? _roadPath;
    private (byte ByteId, byte R, byte G, byte B)[] _roadPalette = Array.Empty<(byte, byte, byte, byte)>();

    public void SyncRoadPalette(List<RoadTypeDto>? roadTypes)
    {
        lock (_lock)
        {
            if (roadTypes == null || roadTypes.Count == 0)
            {
                _roadPalette = Array.Empty<(byte, byte, byte, byte)>();
                return;
            }
            var list = new List<(byte, byte, byte, byte)>(roadTypes.Count);
            foreach (var rt in roadTypes)
            {
                if (rt == null || rt.ByteId == 0 || rt.ByteId == byte.MaxValue)
                    continue;
                YamlWorldStore.ParseHexColor(rt.ColorHex, out var r, out var g, out var b);
                list.Add((rt.ByteId, r, g, b));
            }
            _roadPalette = list.ToArray();
        }
    }

    private readonly Dictionary<string, (byte[] Data, int W, int H, string? Path)> _ambientData = new(StringComparer.Ordinal);

    public const int MaxDimension = 1024;

    public void LoadFromRepo(string repoPath, WorldGenConfigDto config)
    {
        lock (_lock)
        {
            _maskData = null; _maskW = _maskH = 0; _maskPath = config.ContinentMaskPath;
            _heightData = null; _heightW = _heightH = 0; _heightPath = config.HeightmapPath;
            _biomeData = null; _biomeW = _biomeH = 0; _biomePath = config.BiomeMapPath;
            _riverData = null; _riverW = _riverH = 0; _riverPath = config.RiverMaskPath;
            _roadData = null; _roadTypeData = null; _roadW = _roadH = 0; _roadPath = config.RoadMaskPath;

            if (!string.IsNullOrWhiteSpace(config.ContinentMaskPath))
            {
                var disk = ResolveDiskPath(repoPath, config.ContinentMaskPath);
                if (File.Exists(disk))
                    SetGrayFromBytesNoLock("continent", File.ReadAllBytes(disk), 0);
            }

            if (!string.IsNullOrWhiteSpace(config.HeightmapPath))
            {
                var disk = ResolveDiskPath(repoPath, config.HeightmapPath);
                if (File.Exists(disk))
                    SetGrayFromBytesNoLock("height", File.ReadAllBytes(disk), 128);
            }

            if (!string.IsNullOrWhiteSpace(config.BiomeMapPath))
            {
                var disk = ResolveDiskPath(repoPath, config.BiomeMapPath);
                if (File.Exists(disk))
                    SetBiomeFromBytesNoLock(File.ReadAllBytes(disk));
            }

            if (!string.IsNullOrWhiteSpace(config.RiverMaskPath))
            {
                var disk = ResolveDiskPath(repoPath, config.RiverMaskPath);
                if (File.Exists(disk))
                    SetGrayFromBytesNoLock("river", File.ReadAllBytes(disk), 0);
            }

            if (!string.IsNullOrWhiteSpace(config.RoadMaskPath))
            {
                var disk = ResolveDiskPath(repoPath, config.RoadMaskPath);
                if (File.Exists(disk))
                    SetRoadFromBytesNoLock(File.ReadAllBytes(disk));
            }

            _ambientData.Clear();
            foreach (var al in config.AmbientLayers)
            {
                if (string.IsNullOrWhiteSpace(al.Id) || string.IsNullOrWhiteSpace(al.MaskPath))
                    continue;
                var disk = ResolveDiskPath(repoPath, al.MaskPath);
                if (File.Exists(disk))
                    SetAmbientFromBytesNoLock(al.Id.Trim(), File.ReadAllBytes(disk), al.MaskPath);
            }

            _version++;
        }
    }

    public MapLayerMetaDto GetMeta()
    {
        lock (_lock)
        {
            return new MapLayerMetaDto
            {
                Version = _version,
                Continent = new LayerInfoDto { Active = _maskData != null, Width = _maskW, Height = _maskH, ResourcePath = _maskPath },
                Height = new LayerInfoDto { Active = _heightData != null, Width = _heightW, Height = _heightH, ResourcePath = _heightPath },
                Biome = new LayerInfoDto { Active = _biomeData != null, Width = _biomeW, Height = _biomeH, ResourcePath = _biomePath },
                River = new LayerInfoDto { Active = _riverData != null, Width = _riverW, Height = _riverH, ResourcePath = _riverPath },
                Road = new LayerInfoDto { Active = _roadData != null, Width = _roadW, Height = _roadH, ResourcePath = _roadPath },
                Ambient = _ambientData.ToDictionary(
                    kv => kv.Key,
                    kv => new LayerInfoDto { Active = kv.Value.Data.Length > 0, Width = kv.Value.W, Height = kv.Value.H, ResourcePath = kv.Value.Path },
                    StringComparer.Ordinal)
            };
        }
    }

    public MedievalWorldGenImageMaps? BuildSnapshot(
        bool includeMask = true,
        bool includeHeight = true,
        bool includeBiome = true,
        bool includeRiver = true,
        bool includeRoad = true)
    {
        lock (_lock)
        {
            var m = includeMask ? _maskData : null;
            var h = includeHeight ? _heightData : null;
            var b = includeBiome ? _biomeData : null;
            var rv = includeRiver ? _riverData : null;
            var rd = includeRoad ? _roadData : null;
            Dictionary<string, MedievalAmbientMaskData>? am = null;
            foreach (var kv in _ambientData)
            {
                if (kv.Value.Data.Length == 0 || kv.Value.W <= 0 || kv.Value.H <= 0)
                    continue;
                am ??= new Dictionary<string, MedievalAmbientMaskData>(StringComparer.Ordinal);
                am[kv.Key] = new MedievalAmbientMaskData { Data = kv.Value.Data, Width = kv.Value.W, Height = kv.Value.H };
            }

            if (m == null && h == null && b == null && rv == null && rd == null && am == null)
                return null;

            return new MedievalWorldGenImageMaps
            {
                ContinentMask = m,
                MaskWidth = m != null ? _maskW : 0,
                MaskHeight = m != null ? _maskH : 0,
                Heightmap = h,
                HeightWidth = h != null ? _heightW : 0,
                HeightHeight = h != null ? _heightH : 0,
                BiomeMap = b,
                BiomeWidth = b != null ? _biomeW : 0,
                BiomeHeight = b != null ? _biomeH : 0,
                RiverMask = rv,
                RiverWidth = rv != null ? _riverW : 0,
                RiverHeight = rv != null ? _riverH : 0,
                RoadMask = rd,
                RoadTypeMap = rd != null ? _roadTypeData : null,
                RoadWidth = rd != null ? _roadW : 0,
                RoadHeight = rd != null ? _roadH : 0,
                AmbientMasks = am,
                VersionTag = $"mem_v{_version}_{(m != null ? 1 : 0)}{(h != null ? 1 : 0)}{(b != null ? 1 : 0)}{(rv != null ? 1 : 0)}{(rd != null ? 1 : 0)}_a{am?.Count ?? 0}"
            };
        }
    }

    public MapLayerMetaDto SetFromPngBytes(string layer, byte[] pngBytes)
    {
        lock (_lock)
        {
            if (TryParseAmbientLayer(layer, out var ambientId))
            {
                var existingPath = _ambientData.TryGetValue(ambientId, out var prev) ? prev.Path : null;
                SetAmbientFromBytesNoLock(ambientId, pngBytes, existingPath);
                _version++;
                return GetMeta();
            }

            switch (NormLayer(layer))
            {
                case "continent":
                    SetGrayFromBytesNoLock("continent", pngBytes, 0);
                    break;
                case "height":
                    SetGrayFromBytesNoLock("height", pngBytes, 128);
                    break;
                case "biome":
                    SetBiomeFromBytesNoLock(pngBytes);
                    break;
                case "river":
                    SetGrayFromBytesNoLock("river", pngBytes, 0);
                    break;
                case "road":
                    SetRoadFromBytesNoLock(pngBytes);
                    break;
                default:
                    throw new ArgumentException($"Неизвестный слой карты: {layer}");
            }
            _version++;
            return GetMeta();
        }
    }

    public MapLayerMetaDto SetRawGrayLayer(string layer, byte[] data, int w, int h)
    {
        lock (_lock)
        {
            if (TryParseAmbientLayer(layer, out var ambientId))
            {
                var existingPath = _ambientData.TryGetValue(ambientId, out var prev) ? prev.Path : null;
                _ambientData[ambientId] = (data, w, h, existingPath);
                _version++;
                return GetMeta();
            }

            switch (NormLayer(layer))
            {
                case "continent":
                    _maskData = data; _maskW = w; _maskH = h;
                    break;
                case "height":
                    _heightData = data; _heightW = w; _heightH = h;
                    break;
                case "river":
                    _riverData = data; _riverW = w; _riverH = h;
                    break;
                case "road":
                    _roadData = data; _roadTypeData = null; _roadW = w; _roadH = h;
                    break;
                default:
                    throw new ArgumentException($"Ожидается grayscale-слой, получен: {layer}");
            }
            _version++;
            return GetMeta();
        }
    }

    public MapLayerMetaDto SetRawBiomeLayer(byte[] data, int w, int h)
    {
        lock (_lock)
        {
            _biomeData = data; _biomeW = w; _biomeH = h;
            _version++;
            return GetMeta();
        }
    }

    public MapLayerMetaDto ClearLayer(string layer)
    {
        lock (_lock)
        {
            if (TryParseAmbientLayer(layer, out var ambientId))
            {
                _ambientData.Remove(ambientId);
                _version++;
                return GetMeta();
            }

            switch (NormLayer(layer))
            {
                case "continent":
                    _maskData = null; _maskW = _maskH = 0; _maskPath = null;
                    break;
                case "height":
                    _heightData = null; _heightW = _heightH = 0; _heightPath = null;
                    break;
                case "biome":
                    _biomeData = null; _biomeW = _biomeH = 0; _biomePath = null;
                    break;
                case "river":
                    _riverData = null; _riverW = _riverH = 0; _riverPath = null;
                    break;
                case "road":
                    _roadData = null; _roadTypeData = null; _roadW = _roadH = 0; _roadPath = null;
                    break;
                default:
                    throw new ArgumentException($"Неизвестный слой карты: {layer}");
            }
            _version++;
            return GetMeta();
        }
    }

    public byte[]? EncodeLayerPng(string layer)
    {
        lock (_lock)
        {
            if (TryParseAmbientLayer(layer, out var ambientId))
            {
                if (_ambientData.TryGetValue(ambientId, out var entry) && entry.Data.Length > 0)
                    return EncodeGrayPng(entry.Data, entry.W, entry.H);
                return null;
            }

            var norm = NormLayer(layer);
            if (norm == "continent" && _maskData != null)
                return EncodeGrayPng(_maskData, _maskW, _maskH);
            if (norm == "height" && _heightData != null)
                return EncodeGrayPng(_heightData, _heightW, _heightH);
            if (norm == "biome" && _biomeData != null)
                return EncodeBiomePng(_biomeData, _biomeW, _biomeH);
            if (norm == "river" && _riverData != null)
                return EncodeGrayPng(_riverData, _riverW, _riverH);
            if (norm == "road" && _roadData != null)
                return EncodeRoadPng(_roadData, _roadTypeData, _roadW, _roadH, _roadPalette);
            return null;
        }
    }

    public (List<string> SavedFiles, string BackupDir) SaveActiveToRepo(
        string repoPath,
        string backupsDir,
        WorldGenConfigDto config)
    {
        lock (_lock)
        {
            var safeId = new string((config.Id ?? "MedievalDefaultWorldGen")
                .Where(ch => char.IsLetterOrDigit(ch) || ch == '_' || ch == '-')
                .ToArray());
            if (string.IsNullOrEmpty(safeId))
                safeId = "MedievalDefaultWorldGen";

            var mapsDir = Path.Combine(repoPath, "Resources", "WorldGen", "Maps");
            Directory.CreateDirectory(mapsDir);
            Directory.CreateDirectory(backupsDir);
            var backupDir = Path.Combine(backupsDir, DateTime.Now.ToString("yyyyMMdd_HHmmss", CultureInfo.InvariantCulture) + "_maps");
            var saved = new List<string>();

            void SaveOne(string fileName, byte[] png, Action<string> assignPath)
            {
                var full = Path.Combine(mapsDir, fileName);
                if (File.Exists(full))
                {
                    Directory.CreateDirectory(backupDir);
                    File.Copy(full, Path.Combine(backupDir, fileName), overwrite: true);
                }
                var tmp = full + ".spwg.tmp";
                File.WriteAllBytes(tmp, png);
                File.Move(tmp, full, overwrite: true);
                assignPath($"/WorldGen/Maps/{fileName}");
                saved.Add(fileName);
            }

            if (_maskData != null)
            {
                SaveOne($"{safeId}_continent_mask.png", EncodeGrayPng(_maskData, _maskW, _maskH), p =>
                {
                    _maskPath = p;
                    config.ContinentMaskPath = p;
                });
            }

            if (_heightData != null)
            {
                SaveOne($"{safeId}_heightmap.png", EncodeGrayPng(_heightData, _heightW, _heightH), p =>
                {
                    _heightPath = p;
                    config.HeightmapPath = p;
                });
            }

            if (_biomeData != null)
            {
                SaveOne($"{safeId}_biome_map.png", EncodeBiomePng(_biomeData, _biomeW, _biomeH), p =>
                {
                    _biomePath = p;
                    config.BiomeMapPath = p;
                });
            }

            if (_riverData != null)
            {
                SaveOne($"{safeId}_river_mask.png", EncodeGrayPng(_riverData, _riverW, _riverH), p =>
                {
                    _riverPath = p;
                    config.RiverMaskPath = p;
                });
            }

            if (_roadData != null)
            {
                SaveOne($"{safeId}_road_mask.png", EncodeRoadPng(_roadData, _roadTypeData, _roadW, _roadH, _roadPalette), p =>
                {
                    _roadPath = p;
                    config.RoadMaskPath = p;
                });
            }

            var validAmbientIds = new HashSet<string>(StringComparer.Ordinal);
            foreach (var al in config.AmbientLayers)
            {
                if (string.IsNullOrWhiteSpace(al.Id))
                    continue;
                var id = al.Id.Trim();
                validAmbientIds.Add(id);
                if (!_ambientData.TryGetValue(id, out var entry) || entry.Data.Length == 0)
                    continue;
                var safeLayerId = new string(id.Where(ch => char.IsLetterOrDigit(ch) || ch == '_' || ch == '-').ToArray());
                if (string.IsNullOrEmpty(safeLayerId))
                    safeLayerId = "layer";
                SaveOne($"{safeId}_ambient_{safeLayerId}.png", EncodeGrayPng(entry.Data, entry.W, entry.H), p =>
                {
                    al.MaskPath = p;
                    _ambientData[id] = (entry.Data, entry.W, entry.H, p);
                });
            }

            foreach (var staleKey in _ambientData.Keys.Where(k => !validAmbientIds.Contains(k)).ToList())
                _ambientData.Remove(staleKey);

            return (saved, backupDir);
        }
    }

    private void SetAmbientFromBytesNoLock(string id, byte[] bytes, string? path)
    {
        var (buf, w, h) = DecodeGrayBytes(bytes, 0);
        _ambientData[id] = (buf, w, h, path);
    }

    private static (byte[] Buf, int W, int H) DecodeGrayBytes(byte[] bytes, byte transparentValue)
    {
        using var img = Image.Load<Rgba32>(bytes);
        if (img.Width > MaxDimension || img.Height > MaxDimension)
            img.Mutate(x => x.Resize(new ResizeOptions { Size = new Size(MaxDimension, MaxDimension), Mode = ResizeMode.Max }));

        var w = img.Width;
        var h = img.Height;
        var buf = new byte[w * h];
        img.ProcessPixelRows(acc =>
        {
            for (var y = 0; y < h; y++)
            {
                var row = acc.GetRowSpan(y);
                var dst = y * w;
                for (var x = 0; x < w; x++)
                {
                    var p = row[x];
                    var lum = 0.299f * p.R + 0.587f * p.G + 0.114f * p.B;
                    var a = p.A / 255f;
                    buf[dst + x] = (byte)Math.Clamp(MathF.Round(lum * a + transparentValue * (1f - a)), 0f, 255f);
                }
            }
        });
        return (buf, w, h);
    }

    private void SetGrayFromBytesNoLock(string norm, byte[] bytes, byte transparentValue)
    {
        var (buf, w, h) = DecodeGrayBytes(bytes, transparentValue);

        if (norm == "continent")
        {
            _maskData = buf; _maskW = w; _maskH = h;
        }
        else if (norm == "height")
        {
            _heightData = buf; _heightW = w; _heightH = h;
        }
        else if (norm == "river")
        {
            _riverData = buf; _riverW = w; _riverH = h;
        }
        else
        {
            _roadData = buf; _roadTypeData = null; _roadW = w; _roadH = h;
        }
    }

    private void SetRoadFromBytesNoLock(byte[] bytes)
    {
        using var img = Image.Load<Rgba32>(bytes);
        if (img.Width > MaxDimension || img.Height > MaxDimension)
            img.Mutate(x => x.Resize(new ResizeOptions
            {
                Size = new Size(MaxDimension, MaxDimension),
                Mode = ResizeMode.Max,
                Sampler = KnownResamplers.NearestNeighbor
            }));

        var w = img.Width;
        var h = img.Height;
        var mask = new byte[w * h];
        var types = new byte[w * h];
        var pal = _roadPalette;
        img.ProcessPixelRows(acc =>
        {
            for (var y = 0; y < h; y++)
            {
                var row = acc.GetRowSpan(y);
                var dst = y * w;
                for (var x = 0; x < w; x++)
                {
                    var p = row[x];
                    var (m, t) = MedievalWorldGenImageMaps.DecodeRoadPixel(p.R, p.G, p.B, p.A, pal);
                    mask[dst + x] = m;
                    types[dst + x] = t;
                }
            }
        });

        _roadData = mask;
        _roadTypeData = types;
        _roadW = w;
        _roadH = h;
    }

    private static byte[] EncodeRoadPng(byte[] mask, byte[]? types, int w, int h, (byte ByteId, byte R, byte G, byte B)[] palette)
    {
        using var img = new Image<Rgba32>(w, h);
        img.ProcessPixelRows(acc =>
        {
            for (var y = 0; y < h; y++)
            {
                var row = acc.GetRowSpan(y);
                var src = y * w;
                for (var x = 0; x < w; x++)
                {
                    var m = mask[src + x];
                    if (m == 0)
                    {
                        row[x] = new Rgba32(0, 0, 0, 255);
                        continue;
                    }
                    var t = types != null && src + x < types.Length ? types[src + x] : (byte) 0;
                    if (t != 0)
                    {
                        var found = false;
                        for (var i = 0; i < palette.Length; i++)
                        {
                            if (palette[i].ByteId == t)
                            {
                                row[x] = new Rgba32(palette[i].R, palette[i].G, palette[i].B, 255);
                                found = true;
                                break;
                            }
                        }
                        if (found) continue;
                    }
                    row[x] = new Rgba32(m, m, m, 255);
                }
            }
        });
        using var ms = new MemoryStream();
        img.SaveAsPng(ms);
        return ms.ToArray();
    }

    private void SetBiomeFromBytesNoLock(byte[] bytes)
    {
        using var img = Image.Load<Rgba32>(bytes);
        if (img.Width > MaxDimension || img.Height > MaxDimension)
            img.Mutate(x => x.Resize(new ResizeOptions
            {
                Size = new Size(MaxDimension, MaxDimension),
                Mode = ResizeMode.Max,
                Sampler = KnownResamplers.NearestNeighbor
            }));

        var w = img.Width;
        var h = img.Height;
        var buf = new byte[w * h];
        img.ProcessPixelRows(acc =>
        {
            for (var y = 0; y < h; y++)
            {
                var row = acc.GetRowSpan(y);
                var dst = y * w;
                for (var x = 0; x < w; x++)
                {
                    var p = row[x];
                    buf[dst + x] = MedievalWorldGenImageMaps.MatchBiomeColor(p.R, p.G, p.B, p.A);
                }
            }
        });

        _biomeData = buf; _biomeW = w; _biomeH = h;
    }

    private static byte[] EncodeGrayPng(byte[] data, int w, int h)
    {
        using var img = new Image<Rgba32>(w, h);
        img.ProcessPixelRows(acc =>
        {
            for (var y = 0; y < h; y++)
            {
                var row = acc.GetRowSpan(y);
                var src = y * w;
                for (var x = 0; x < w; x++)
                {
                    var v = data[src + x];
                    row[x] = new Rgba32(v, v, v, 255);
                }
            }
        });
        using var ms = new MemoryStream();
        img.SaveAsPng(ms);
        return ms.ToArray();
    }

    private static byte[] EncodeBiomePng(byte[] data, int w, int h)
    {
        using var img = new Image<Rgba32>(w, h);
        img.ProcessPixelRows(acc =>
        {
            for (var y = 0; y < h; y++)
            {
                var row = acc.GetRowSpan(y);
                var src = y * w;
                for (var x = 0; x < w; x++)
                {
                    var (r, g, b, a) = MedievalWorldGenImageMaps.GetBiomeColor(data[src + x]);
                    row[x] = new Rgba32(r, g, b, a);
                }
            }
        });
        using var ms = new MemoryStream();
        img.SaveAsPng(ms);
        return ms.ToArray();
    }

    private static string ResolveDiskPath(string repoPath, string resPath)
    {
        var rel = resPath.Trim().TrimStart('/', '\\').Replace('/', Path.DirectorySeparatorChar);
        return Path.Combine(repoPath, "Resources", rel);
    }

    private static bool TryParseAmbientLayer(string layer, out string id)
    {
        id = string.Empty;
        var s = (layer ?? string.Empty).Trim();
        if (!s.StartsWith("ambient:", StringComparison.OrdinalIgnoreCase))
            return false;
        id = s["ambient:".Length..].Trim();
        return id.Length > 0;
    }

    private static string NormLayer(string layer) => (layer ?? string.Empty).Trim().ToLowerInvariant();
}
