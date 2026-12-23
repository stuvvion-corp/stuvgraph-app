import SwiftUI

// Contratos de `api/v1/observability` (roles OWNER y ADMIN): solo peticiones hechas con clave API.
struct TrafficOverview: Decodable { let totals: TrafficTotals; let previous: PreviousTotals; let routes: [RouteStats]; let consumers: [ConsumerStats] }
struct TrafficTotals: Decodable { let requests: Int; let errors4xx: Int; let errors5xx: Int; let bytes: Int; let latencyMs: Latency }
struct PreviousTotals: Decodable { let requests: Int }
struct Latency: Decodable { let p50: Double; let p95: Double }
struct RouteStats: Decodable { let method: String; let route: String; let requests: Int; let errors: Int; let p95: Double }
/// `credential`: nombre de la clave API, o nil si ya se borró.
struct ConsumerStats: Decodable { let credential: String?; let requests: Int; let errors: Int }
struct RequestLog: Decodable, Identifiable {
    let id: Int; let requestId: String; let method: String; let route: String; let status: Int; let durationMs: Int
    let credential: String?; let error: String?; let createdAt: String
}
struct RequestLogPage: Decodable {
    struct Meta: Decodable { let nextBeforeId: Int? }
    let data: [Res<RequestLog>]; let meta: Meta?
}

private enum TrafficPeriod: String, CaseIterable, Identifiable {
    case hour = "1h", day = "24h", week = "7d", month = "30d"
    var id: String { rawValue }
    var label: String { switch self { case .hour: return "1 hora"; case .day: return "24 h"; case .week: return "7 días"; case .month: return "30 días" } }
}
private enum TrafficSection: String, CaseIterable, Identifiable {
    case overview = "Resumen", requests = "Peticiones"
    var id: String { rawValue }
}
private enum StatusFilter: String, CaseIterable, Identifiable {
    case all = "", client = "4xx", server = "5xx"
    var id: String { rawValue }
    var label: String { switch self { case .all: return "Todas"; case .client: return "Rechazadas"; case .server: return "Error del servidor" } }
}

private struct TrafficQuery: Equatable { let section: TrafficSection; let period: TrafficPeriod; let filter: StatusFilter }

/// Vive en la pantalla y no en las filas: `List` crea y destruye filas al desplazarse.
@MainActor
private final class TrafficModel: ObservableObject {
    @Published private(set) var overview: TrafficOverview?
    @Published private(set) var requests: [RequestLog] = []
    @Published private(set) var next: Int?
    @Published private(set) var loading = true
    @Published private(set) var error: String?
    private var query: TrafficQuery?

    func start(_ query: TrafficQuery) async {
        self.query = query
        overview = nil; requests = []; next = nil
        await load()
    }

    /// Resumen, o la siguiente página de peticiones (hacia atrás por id).
    func load() async {
        guard let query else { return }
        loading = true; error = nil
        do {
            switch query.section {
            case .overview:
                let result: Doc<Res<TrafficOverview>> = try await Api.get("api/v1/observability/overview", query: ["period": query.period.rawValue])
                guard query == self.query else { return }
                overview = result.data.attributes
            case .requests:
                let page: RequestLogPage = try await Api.get("api/v1/observability/logs",
                    query: ["period": query.period.rawValue, "status": query.filter.rawValue, "beforeId": next.map(String.init)])
                guard query == self.query else { return }
                requests += page.data.map(\.attributes); next = page.meta?.nextBeforeId
            }
        } catch {
            guard query == self.query else { return }
            self.error = error.localizedDescription
        }
        loading = false
    }
}

/// Tráfico de la API del proyecto activo. Misma información que la web y Android.
struct ObservabilityView: View {
    @StateObject private var model = TrafficModel()
    @State private var section = TrafficSection.overview
    @State private var period = TrafficPeriod.day
    @State private var filter = StatusFilter.all

    private var query: TrafficQuery { TrafficQuery(section: section, period: period, filter: section == .overview ? .all : filter) }

    var body: some View {
        List {
            Section {
                Picker("Sección", selection: $section) { ForEach(TrafficSection.allCases) { Text($0.rawValue).tag($0) } }
                Picker("Periodo", selection: $period) { ForEach(TrafficPeriod.allCases) { Text($0.label).tag($0) } }
                if section == .requests {
                    Picker("Resultado", selection: $filter) { ForEach(StatusFilter.allCases) { Text($0.label).tag($0) } }
                }
            } footer: { Text("Peticiones hechas con tus claves API.") }
            .pickerStyle(.segmented)

            if section == .overview, let overview = model.overview { OverviewSections(data: overview) }
            if section == .requests, !model.requests.isEmpty { Section { ForEach(model.requests) { RequestRow(request: $0) } } }

            if model.loading { ProgressView() }
            else if let error = model.error {
                Text(error).foregroundStyle(.red)
                Button("Reintentar") { Task { await model.load() } }
            }
            else if section == .requests {
                if model.requests.isEmpty { Text("Sin peticiones con este filtro.").foregroundStyle(.secondary) }
                else if model.next != nil { Button("Ver más") { Task { await model.load() } } }
            }
        }
        .navigationTitle("Observabilidad")
        .task(id: query) { await model.start(query) }
    }
}

private struct OverviewSections: View {
    let data: TrafficOverview

    var body: some View {
        Section("Resumen") {
            LabeledContent("Peticiones", value: "\(data.totals.requests)")
            LabeledContent("Periodo anterior", value: "\(data.previous.requests)")
            LabeledContent("Rechazadas", value: "\(data.totals.errors4xx)")
            LabeledContent("Error del servidor", value: "\(data.totals.errors5xx)")
            LabeledContent("La mitad responde en", value: "\(Int(data.totals.latencyMs.p50.rounded())) ms")
            LabeledContent("El 95 % responde en", value: "\(Int(data.totals.latencyMs.p95.rounded())) ms")
            LabeledContent("Datos enviados", value: String(format: "%.1f MB", Double(data.totals.bytes) / 1_048_576))
        }
        if !data.routes.isEmpty {
            Section("Rutas más usadas") {
                ForEach(Array(data.routes.enumerated()), id: \.offset) { _, r in
                    CountRow(title: "\(r.method) \(r.route)", detail: "95 % en \(Int(r.p95.rounded())) ms. \(errorCount(r.errors))", count: r.requests)
                }
            }
        }
        if !data.consumers.isEmpty {
            Section("Claves API con más uso") {
                ForEach(Array(data.consumers.enumerated()), id: \.offset) { _, c in
                    CountRow(title: c.credential ?? "Clave eliminada", detail: errorCount(c.errors), count: c.requests)
                }
            }
        }
    }
}

private struct RequestRow: View {
    let request: RequestLog
    private var detail: String {
        [localTime(request.createdAt), "\(request.durationMs) ms", request.credential, request.error].compactMap { $0 }.joined(separator: " · ")
    }

    var body: some View {
        HStack(alignment: .firstTextBaseline, spacing: 12) {
            VStack(alignment: .leading, spacing: 2) {
                Text("\(request.method) \(request.route)").font(.subheadline.bold())
                Text(detail).font(.caption).foregroundStyle(.secondary)
                Text("ID \(request.requestId)").font(.caption2).foregroundStyle(.secondary).textSelection(.enabled)
            }
            Spacer()
            Text(String(request.status)).monospacedDigit().foregroundStyle(request.status >= 400 ? Color.red : Color.secondary)
        }
    }
}

private struct CountRow: View {
    let title: String; let detail: String; let count: Int
    var body: some View {
        HStack(alignment: .firstTextBaseline, spacing: 12) {
            VStack(alignment: .leading, spacing: 2) {
                Text(title).font(.subheadline.bold())
                Text(detail).font(.caption).foregroundStyle(.secondary)
            }
            Spacer()
            Text("\(count)").monospacedDigit()
        }
    }
}

private func errorCount(_ count: Int) -> String { count == 0 ? "Sin errores" : "Con error: \(count)" }

/// Fecha y hora de Ecuador continental (UTC−5, sin horario de verano), igual que en Android.
private func localTime(_ iso: String) -> String {
    let parser = ISO8601DateFormatter()
    guard let date = parser.date(from: iso.replacingOccurrences(of: #"\.\d+"#, with: "", options: .regularExpression)) else { return iso }
    let output = DateFormatter()
    output.locale = Locale(identifier: "en_US_POSIX"); output.timeZone = TimeZone(secondsFromGMT: -5 * 3600); output.dateFormat = "yyyy-MM-dd HH:mm"
    return output.string(from: date)
}
