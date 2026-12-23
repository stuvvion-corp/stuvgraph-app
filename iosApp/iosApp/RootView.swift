import SwiftUI

/// Navegación inicial: proyectos → tipos → entradas → detalle (lectura). La edición completa está en el panel web.
struct RootView: View {
    @ObservedObject var session: SessionModel
    @State private var projects: [Res<Project>] = []
    @State private var types: [ContentType] = []
    @State private var error: String?

    var body: some View {
        NavigationStack {
            List {
                if let error { Text(error).foregroundStyle(.red) }
                Section("Contenido") {
                    ForEach(types, id: \.apiId) { t in NavigationLink(t.name) { EntriesView(type: t) } }
                }
                if session.snapshot?.canManage == true { Section { NavigationLink("Observabilidad") { ObservabilityView() } } }
                Section("Proyecto") {
                    ForEach(projects) { p in
                        Button { session.select(project: p.id) } label: {
                            HStack { Text(p.attributes.name); Spacer(); if p.id == session.projectId { Image(systemName: "checkmark") } }
                        }
                    }
                }
                Section { Button("Cerrar sesión", role: .destructive) { session.signOut() } }
            }
            .navigationTitle(projects.first { $0.id == session.projectId }?.attributes.name ?? "StuvGraph")
            .task(id: session.projectId) { await load() }
            .refreshable { await load() }
        }
    }

    private func load() async {
        do {
            error = nil
            projects = (try await Api.get("api/v1/projects") as Doc<[Res<Project>]>).data
            types = (try await Api.get("api/v1/content-types") as Doc<[Res<ContentType>]>).data.map(\.attributes).filter { $0.kind != "COMPONENT" }
        } catch { self.error = error.localizedDescription }
    }
}

struct EntriesView: View {
    let type: ContentType
    @State private var entries: [Res<Entry>] = []
    @State private var error: String?

    var body: some View {
        List {
            if let error { Text(error).foregroundStyle(.red) }
            ForEach(entries) { e in
                NavigationLink { EntryDetailView(entry: e.attributes) } label: {
                    HStack { Text(e.attributes.title); Spacer(); Text(e.attributes.status).font(.caption).foregroundStyle(.secondary) }
                }
            }
        }
        .navigationTitle(type.name)
        .task {
            do { entries = (try await Api.get("api/v1/entries/\(type.apiId)", query: ["sort": "-updatedAt", "page[size]": "50"]) as Doc<[Res<Entry>]>).data }
            catch { self.error = error.localizedDescription }
        }
    }
}

struct EntryDetailView: View {
    let entry: Entry
    var body: some View {
        List {
            ForEach((entry.values ?? [:]).sorted { $0.key < $1.key }, id: \.key) { k, v in
                VStack(alignment: .leading) { Text(k).font(.caption).foregroundStyle(.secondary); Text(v.description) }
            }
        }
        .navigationTitle(entry.title)
    }
}
