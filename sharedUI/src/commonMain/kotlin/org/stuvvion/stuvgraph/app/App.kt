package org.stuvvion.stuvgraph.app

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.safeContentPadding
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import kotlinx.coroutines.launch
import org.stuvvion.stuvgraph.app.auth.AuthFlow
import org.stuvvion.stuvgraph.app.core.auth.SessionState
import org.stuvvion.stuvgraph.app.di.AppContainer
import org.stuvvion.stuvgraph.app.navigation.AppNavigation
import org.stuvvion.stuvgraph.app.ui.AmbientBackground
import org.stuvvion.stuvgraph.app.ui.GlassTheme

/** UI Compose (Android, iOS, macOS y Windows) de StuvGraph Studio. Sesión y contratos viven en sharedLogic; la identidad la emite Management. */
@Composable
fun App(container: AppContainer) {
    val session = container.session
    val scope = rememberCoroutineScope()
    val state by session.state.collectAsState()
    var appearance by remember { mutableStateOf("system") }

    LaunchedEffect(Unit) { session.start() }

    GlassTheme(appearance) {
        AmbientBackground {
            Surface(Modifier.fillMaxSize().safeContentPadding(), color = Color.Transparent, contentColor = MaterialTheme.colorScheme.onSurface) {
                when (val s = state) {
                    SessionState.Unknown, SessionState.SigningIn -> Column(Modifier.fillMaxSize(), verticalArrangement = Arrangement.Center, horizontalAlignment = Alignment.CenterHorizontally) {
                        CircularProgressIndicator()
                    }
                    is SessionState.SignedOut -> AuthFlow(container, s.message, "StuvGraph Studio")
                    is SessionState.SignedIn -> AppNavigation(s.user, container, appearance, { appearance = it }) { scope.launch { container.signOut() } }
                }
            }
        }
    }
}
