import Foundation
import SharedLogic

/// Error de API con el mensaje del backend o del cliente (status 0 = red/timeout).
struct ApiFailure: LocalizedError {
    let status: Int
    let message: String
    var errorDescription: String? { message }
}

/// Pasarela autenticada hacia stuvgraph-api (Kotlin `IosApiGateway`): Bearer, refresh, X-Project-Id y X-Locale.
enum Api {
    static var gateway: IosApiGateway?
    private static let decoder = JSONDecoder()

    static func send(_ method: String, _ path: String, query: [String: String?] = [:], body: [String: Any]? = nil, locale: String? = nil) async throws -> Data {
        guard let gateway else { throw ApiFailure(status: 0, message: "Sesión no iniciada") }
        var components = URLComponents()
        components.path = path
        let items = query.compactMap { k, v in v.flatMap { $0.isEmpty ? nil : URLQueryItem(name: k, value: $0) } }
        if !items.isEmpty { components.queryItems = items.sorted { $0.name < $1.name } }
        let fullPath = components.string ?? path
        let bodyText: String? = try body.map { String(decoding: try JSONSerialization.data(withJSONObject: $0), as: UTF8.self) }

        return try await withCheckedThrowingContinuation { continuation in
            gateway.request(method: method, path: fullPath, body: bodyText, locale: locale) { response in
                if response.status >= 200 && response.status < 300 {
                    continuation.resume(returning: Data(response.body.utf8))
                } else {
                    continuation.resume(throwing: ApiFailure(status: Int(response.status), message: response.errorMessage ?? "Error HTTP \(response.status)"))
                }
                return KotlinUnit()
            }
        }
    }

    static func get<T: Decodable>(_ path: String, query: [String: String?] = [:]) async throws -> T {
        try decoder.decode(T.self, from: try await send("GET", path, query: query))
    }
}

// MARK: - Contratos de stuvgraph-api (docs/API.md)

struct Doc<T: Decodable>: Decodable { let data: T }
struct Res<A: Decodable>: Decodable, Identifiable { let id: String; let attributes: A }
struct Project: Decodable { let name: String; let slug: String; let defaultLocale: String; let locales: [String] }
struct ContentType: Decodable { let apiId: String; let name: String; let kind: String }
struct Entry: Decodable {
    let slug: String?
    let status: String
    let version: Int
    let values: [String: JSONValue]?
    var title: String {
        for k in ["title", "name", "titulo", "nombre"] { if case .string(let s)? = values?[k], !s.isEmpty { return s } }
        return slug ?? "(sin título)"
    }
}

/// Valor JSON genérico para mostrar los campos de una entrada.
enum JSONValue: Decodable, CustomStringConvertible {
    case string(String), number(Double), bool(Bool), object([String: JSONValue]), array([JSONValue]), null
    init(from decoder: Decoder) throws {
        let c = try decoder.singleValueContainer()
        if c.decodeNil() { self = .null }
        else if let v = try? c.decode(Bool.self) { self = .bool(v) }
        else if let v = try? c.decode(Double.self) { self = .number(v) }
        else if let v = try? c.decode(String.self) { self = .string(v) }
        else if let v = try? c.decode([JSONValue].self) { self = .array(v) }
        else { self = .object(try c.decode([String: JSONValue].self)) }
    }
    var description: String {
        switch self {
        case .string(let s): return s
        case .number(let n): return n.truncatingRemainder(dividingBy: 1) == 0 ? String(Int(n)) : String(n)
        case .bool(let b): return b ? "Sí" : "No"
        case .array(let a): return a.map(\.description).joined(separator: ", ")
        case .object(let o): return o.map { "\($0.key): \($0.value)" }.joined(separator: " · ")
        case .null: return "—"
        }
    }
}
