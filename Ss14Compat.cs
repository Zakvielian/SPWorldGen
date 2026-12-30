// Minimal SS14 / RobustToolbox compatibility shims so the real MedievalWorldGenerator.cs
// and FastNoiseLite.cs compile and run standalone in SPWorldGen with zero game dependencies.

global using Robust.Shared.GameObjects;
global using Robust.Shared.Maths;
global using Robust.Shared.Prototypes;
global using Robust.Shared.Serialization;
global using Robust.Shared.Serialization.Manager.Attributes;

using System.Globalization;
using System.Numerics;

namespace Robust.Shared.Maths
{
    public readonly struct Vector2i : IEquatable<Vector2i>
    {
        public readonly int X;
        public readonly int Y;

        public Vector2i(int x, int y)
        {
            X = x;
            Y = y;
        }

        public static readonly Vector2i Zero = new(0, 0);

        public static Vector2i operator +(Vector2i a, Vector2i b) => new(a.X + b.X, a.Y + b.Y);
        public static Vector2i operator -(Vector2i a, Vector2i b) => new(a.X - b.X, a.Y - b.Y);
        public static Vector2i operator -(Vector2i a) => new(-a.X, -a.Y);
        public static Vector2i operator *(Vector2i a, int s) => new(a.X * s, a.Y * s);
        public static Vector2i operator /(Vector2i a, int s) => new(a.X / s, a.Y / s);
        public static bool operator ==(Vector2i a, Vector2i b) => a.X == b.X && a.Y == b.Y;
        public static bool operator !=(Vector2i a, Vector2i b) => !(a == b);

        public static implicit operator Vector2(Vector2i v) => new(v.X, v.Y);

        public bool Equals(Vector2i other) => X == other.X && Y == other.Y;
        public override bool Equals(object? obj) => obj is Vector2i other && Equals(other);
        public override int GetHashCode() => HashCode.Combine(X, Y);
        public override string ToString() => $"({X}, {Y})";
    }

    public readonly struct Box2 : IEquatable<Box2>
    {
        public readonly float Left;
        public readonly float Bottom;
        public readonly float Right;
        public readonly float Top;

        public Box2(float left, float bottom, float right, float top)
        {
            Left = left;
            Bottom = bottom;
            Right = right;
            Top = top;
        }

        public Box2(Vector2 bottomLeft, Vector2 topRight)
        {
            Left = bottomLeft.X;
            Bottom = bottomLeft.Y;
            Right = topRight.X;
            Top = topRight.Y;
        }

        public Vector2 BottomLeft => new(Left, Bottom);
        public Vector2 TopRight => new(Right, Top);
        public Vector2 Center => new((Left + Right) * 0.5f, (Bottom + Top) * 0.5f);
        public float Width => Right - Left;
        public float Height => Top - Bottom;
        public Vector2 Size => new(Width, Height);

        public bool Contains(Vector2 point) =>
            point.X >= Left && point.X <= Right && point.Y >= Bottom && point.Y <= Top;

        public bool Contains(float x, float y) =>
            x >= Left && x <= Right && y >= Bottom && y <= Top;

        public bool Intersects(Box2 other) =>
            !(other.Left > Right || other.Right < Left || other.Bottom > Top || other.Top < Bottom);

        public Box2 Enlarged(float size) =>
            new(Left - size, Bottom - size, Right + size, Top + size);

        public bool Equals(Box2 other) =>
            Left.Equals(other.Left) && Bottom.Equals(other.Bottom) && Right.Equals(other.Right) && Top.Equals(other.Top);

        public override bool Equals(object? obj) => obj is Box2 other && Equals(other);
        public override int GetHashCode() => HashCode.Combine(Left, Bottom, Right, Top);
        public static bool operator ==(Box2 a, Box2 b) => a.Equals(b);
        public static bool operator !=(Box2 a, Box2 b) => !a.Equals(b);
        public override string ToString() => $"({Left}, {Bottom}, {Right}, {Top})";
    }

    public readonly struct Angle : IEquatable<Angle>
    {
        public readonly double Theta;

        public Angle(double theta)
        {
            Theta = theta;
        }

        public static readonly Angle Zero = new(0.0);

        public double Degrees => Theta * (180.0 / Math.PI);

        public static Angle FromDegrees(double degrees) => new(degrees * (Math.PI / 180.0));
        public static Angle FromDegrees(float degrees) => new(degrees * (Math.PI / 180.0));
        public static Angle FromRadians(double radians) => new(radians);

        public static implicit operator Angle(double radians) => new(radians);
        public static bool operator ==(Angle a, Angle b) => a.Theta.Equals(b.Theta);
        public static bool operator !=(Angle a, Angle b) => !a.Theta.Equals(b.Theta);

        public bool Equals(Angle other) => Theta.Equals(other.Theta);
        public override bool Equals(object? obj) => obj is Angle other && Equals(other);
        public override int GetHashCode() => Theta.GetHashCode();
        public override string ToString() => $"{Degrees.ToString("0.##", CultureInfo.InvariantCulture)}°";
    }
}

namespace Robust.Shared.GameObjects
{
    public readonly struct EntityUid : IEquatable<EntityUid>
    {
        public readonly int Id;
        public static readonly EntityUid Invalid = new(0);

        public EntityUid(int id) => Id = id;

        public bool Equals(EntityUid other) => Id == other.Id;
        public override bool Equals(object? obj) => obj is EntityUid other && Equals(other);
        public override int GetHashCode() => Id;
        public override string ToString() => Id.ToString(CultureInfo.InvariantCulture);
        public static bool operator ==(EntityUid a, EntityUid b) => a.Id == b.Id;
        public static bool operator !=(EntityUid a, EntityUid b) => a.Id != b.Id;
    }
}

namespace Robust.Shared.Map
{
    public readonly struct Tile : IEquatable<Tile>
    {
        public readonly ushort TypeId;
        public readonly byte Flags;
        public readonly byte Variant;

        public Tile(ushort typeId, byte flags = 0, byte variant = 0)
        {
            TypeId = typeId;
            Flags = flags;
            Variant = variant;
        }

        public static readonly Tile Empty = new(0);

        public bool Equals(Tile other) => TypeId == other.TypeId && Flags == other.Flags && Variant == other.Variant;
        public override bool Equals(object? obj) => obj is Tile other && Equals(other);
        public override int GetHashCode() => HashCode.Combine(TypeId, Flags, Variant);
    }
}

namespace Robust.Shared.Prototypes
{
    public interface IPrototype
    {
        string ID { get; }
    }

    [AttributeUsage(AttributeTargets.Class, Inherited = false)]
    public sealed class PrototypeAttribute : Attribute
    {
        public readonly string Type;
        public PrototypeAttribute(string type) => Type = type;
    }

    public readonly struct ProtoId<T> : IEquatable<ProtoId<T>> where T : class, IPrototype
    {
        public readonly string Id;

        public ProtoId(string id) => Id = id;

        public static implicit operator string(ProtoId<T> proto) => proto.Id ?? string.Empty;
        public static implicit operator ProtoId<T>(string id) => new(id);

        public bool Equals(ProtoId<T> other) => string.Equals(Id, other.Id, StringComparison.Ordinal);
        public override bool Equals(object? obj) => obj is ProtoId<T> other && Equals(other);
        public override int GetHashCode() => Id?.GetHashCode(StringComparison.Ordinal) ?? 0;
        public override string ToString() => Id ?? string.Empty;
        public static bool operator ==(ProtoId<T> a, ProtoId<T> b) => a.Equals(b);
        public static bool operator !=(ProtoId<T> a, ProtoId<T> b) => !a.Equals(b);
    }
}

namespace Robust.Shared.Serialization
{
    [AttributeUsage(AttributeTargets.Class | AttributeTargets.Struct | AttributeTargets.Enum)]
    public sealed class NetSerializableAttribute : Attribute;

    public interface ISerializationHooks
    {
        void BeforeSerialization() { }
        void AfterDeserialization() { }
    }
}

namespace Robust.Shared.Serialization.Manager.Attributes
{
    [AttributeUsage(AttributeTargets.Class | AttributeTargets.Struct)]
    public sealed class DataDefinitionAttribute : Attribute;

    [AttributeUsage(AttributeTargets.Field | AttributeTargets.Property)]
    public sealed class DataFieldAttribute : Attribute
    {
        public string? Tag { get; }
        public bool Required { get; set; }

        public DataFieldAttribute(string? tag = null, bool required = false)
        {
            Tag = tag;
            Required = required;
        }
    }

    [AttributeUsage(AttributeTargets.Field | AttributeTargets.Property)]
    public sealed class IdDataFieldAttribute : Attribute;
}

namespace Robust.Shared.Utility
{
    public readonly struct ResPath : IEquatable<ResPath>
    {
        public readonly string CanonPath;

        public ResPath(string? path) => CanonPath = path ?? string.Empty;

        public static implicit operator ResPath(string path) => new(path);
        public static implicit operator string(ResPath path) => path.CanonPath ?? string.Empty;

        public bool Equals(ResPath other) => string.Equals(CanonPath, other.CanonPath, StringComparison.Ordinal);
        public override bool Equals(object? obj) => obj is ResPath other && Equals(other);
        public override int GetHashCode() => CanonPath?.GetHashCode(StringComparison.Ordinal) ?? 0;
        public override string ToString() => CanonPath ?? string.Empty;
    }
}

namespace Content.Shared.Imperial.Medieval.WorldGen
{
    /// <summary>
    /// Matches MedievalRiverAnchorRole in SW-public-zak/Content.Shared/Imperial/Medieval/WorldGen/MedievalRiverAnchorComponent.cs.
    /// </summary>
    [Serializable, NetSerializable]
    public enum MedievalRiverAnchorRole : byte
    {
        Start = 0,
        Waypoint = 1,
        End = 2
    }

    /// <summary>
    /// Placeholder referenced only by XML doc comments in MedievalWorldGenData.cs.
    /// </summary>
    public sealed class MedievalWorldGenComponent;
}
