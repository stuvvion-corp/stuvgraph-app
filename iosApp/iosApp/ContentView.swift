import SwiftUI
import SharedLogic

/// Sesión de sharedLogic (tokens en el Keychain) expuesta a SwiftUI, igual que en manager.
@MainActor
final class SessionModel: ObservableObject {
    @Published var snapshot: SessionSnapshot? = nil
    @Published var projectId: String? = nil
    private let facade: SessionFacade
    private var stopObserving: (() -> KotlinUnit)?
    private var stopProject: (() -> KotlinUnit)?

    init() {
        func info(_ key: String) -> String { Bundle.main.object(forInfoDictionaryKey: key) as? String ?? "" }
        facade = IosSessionKt.createIosSession(
            managementBaseUrl: info("StuvvionApiBaseUrl"),
            cmsBaseUrl: info("StuvgraphApiBaseUrl"),
            environment: info("StuvvionEnvironment")
        )
        stopObserving = facade.observe { [weak self] snapshot in
            Task { @MainActor in self?.snapshot = snapshot }
            return KotlinUnit()
        }
        stopProject = facade.observeProject { [weak self] id in
            Task { @MainActor in self?.projectId = id }
            return KotlinUnit()
        }
        Api.gateway = IosApiGatewayKt.createIosGateway(session: facade)
        facade.start()
    }

    func signIn(email: String, password: String) { facade.signIn(email: email, password: password) }
    func signOut() { facade.signOut() }
    func select(project: String) { facade.selectProject(projectId: project) }
}

struct ContentView: View {
    @StateObject private var session = SessionModel()

    var body: some View {
        switch session.snapshot?.status {
        case "SIGNED_IN": RootView(session: session)
        case "SIGNED_OUT": LoginView(session: session)
        default: ProgressView()
        }
    }
}

struct LoginView: View {
    @ObservedObject var session: SessionModel
    @State private var email = ""
    @State private var password = ""

    var body: some View {
        VStack(alignment: .leading, spacing: 16) {
            Text("StuvGraph Studio").font(.largeTitle.bold())
            Text("Entra con tu cuenta de STUVVION.").foregroundStyle(.secondary)
            TextField("Correo", text: $email).textContentType(.username).keyboardType(.emailAddress).textInputAutocapitalization(.never).textFieldStyle(.roundedBorder)
            SecureField("Contraseña", text: $password).textContentType(.password).textFieldStyle(.roundedBorder)
            if let message = session.snapshot?.message { Text(message).foregroundStyle(.red) }
            Button("Entrar") { session.signIn(email: email, password: password); password = "" }
                .buttonStyle(.borderedProminent).frame(maxWidth: .infinity).disabled(email.isEmpty || password.isEmpty)
        }
        .padding(24)
    }
}
