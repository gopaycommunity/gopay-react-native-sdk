package cz.gopay.reactnative

import android.content.Context
import android.content.pm.ApplicationInfo
import android.util.Log
import android.view.View
import android.view.ViewGroup
import android.view.ViewTreeObserver
import android.view.inputmethod.InputMethodManager
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.platform.ComposeView
import androidx.compose.ui.platform.ViewCompositionStrategy
import androidx.compose.ui.platform.findViewTreeCompositionContext
import androidx.lifecycle.findViewTreeLifecycleOwner
import androidx.savedstate.findViewTreeSavedStateRegistryOwner
import cz.gopay.sdk.locales.GopayLocaleStrings
import cz.gopay.sdk.ui.PaymentCardForm
import cz.gopay.sdk.ui.PaymentCardFormTheme
import cz.gopay.sdk.ui.PaymentCardFormValidationDisplay
import expo.modules.kotlin.AppContext
import expo.modules.kotlin.viewevent.EventDispatcher
import expo.modules.kotlin.views.ExpoView
import kotlin.math.abs

/**
 * Hosts the SDK's Compose `PaymentCardForm` as it is, in a [ComposeView] that composes with the
 * lifecycle and saved state owners of its window, the Activity's or the dialog's (see
 * [onAttachedToWindow]); the form needs no ViewModelStore. The composition is disposed when the
 * view leaves the window, which unregisters the form in the SDK, drops its card and releases
 * the `FLAG_SECURE` it put on the window.
 *
 * React Native gives the width; the form's height is measured here and reported to JS through
 * `onFormHeightChange`, which the JS component applies as the view's height. Nothing about the
 * card crosses the bridge: the form keeps it and hands it to the SDK itself. Besides the height,
 * only two booleans leave the form: its validity (`onFormValidityChange`) and, while JS drives it,
 * the SDK changing the submit flag (`onFormSubmitAttemptedChange`).
 *
 * The props are Compose state read by the one `PaymentCardForm` call, so a new one recomposes the
 * form in place and the card typed into it stays whatever prop changes.
 */
class PaymentCardFormView(context: Context, appContext: AppContext) : ExpoView(context, appContext) {
  /** Internal to the JS component, not a public prop. */
  private val onFormHeightChange by EventDispatcher()
  /** Internal: the form's validity, each time it changes. */
  private val onFormValidityChange by EventDispatcher()
  /** Internal: the SDK raising or lowering the submit flag that JS drives. */
  private val onFormSubmitAttemptedChange by EventDispatcher()

  /** Measured and laid out by Android, so a change of the Compose content reaches the layout. */
  override val shouldUseAndroidLayout: Boolean = true

  /**
   * The `formId` the form registers under in the SDK. The form is composed when it arrives; when it
   * changes later, the SDK moves the registration and the typed card to the new id itself.
   */
  var formId: String? by mutableStateOf(null)

  /** The theme JS sent, the SDK's default when it sent none. */
  var theme: PaymentCardFormTheme by mutableStateOf(PaymentCardFormTheme())
  var locale: String? by mutableStateOf(null)
  /** The strings JS sent; null, or an incomplete set, leaves the form to [locale]. */
  var localeStrings: GopayLocaleStrings? by mutableStateOf(null)
  var validation: PaymentCardFormValidationDisplay by mutableStateOf(PaymentCardFormValidationDisplay.HIDDEN)
  var allowsAutofill: Boolean by mutableStateOf(false)
  /** The submit flag as JS drives it, null while JS leaves it to the form. */
  var submitAttempted: Boolean? = null
    set(value) {
      field = value
      if (value == null) pendingSubmitAttempted = null
      flagForTheForm = pendingSubmitAttempted ?: value
    }

  /**
   * The number of the last report JS has answered. Until it has answered the last one, the form
   * gets the value reported last rather than [submitAttempted], which may still be the value from
   * before the report: a second change the SDK makes before JS answers is then judged against the
   * reported value and not lost.
   */
  var submitAttemptedAck: Int = 0
    set(value) {
      field = maxOf(field, value)
      if (field >= reportedSubmitSeq) pendingSubmitAttempted = null
      flagForTheForm = pendingSubmitAttempted ?: submitAttempted
    }

  /** The value reported last, until JS answers it; null when JS has answered every report. */
  private var pendingSubmitAttempted: Boolean? = null

  /** How many changes of the flag the view has reported to JS. */
  private var reportedSubmitSeq = 0

  /** The flag the form shows: the pending report, else the value JS sent, null for none. */
  private var flagForTheForm: Boolean? by mutableStateOf(null)

  /** The validity last told to JS, null before the form first told it. */
  private var reportedValidity: Boolean? = null

  /** The last height reported to JS, in dp. */
  private var reportedHeight = 0f

  private val composeView = ComposeView(context).also { view ->
    view.setViewCompositionStrategy(ViewCompositionStrategy.DisposeOnDetachedFromWindow)
    view.setContent {
      formId?.let {
        val hostSubmitAttempted = flagForTheForm
        PaymentCardForm(
          formId = it,
          locale = locale,
          localeStrings = localeStrings,
          theme = theme,
          validation = validation,
          allowsAutofill = allowsAutofill,
          onValidityChange = ::reportValidity,
          submitAttempted = hostSubmitAttempted,
          // Only while JS drives the flag, as the iOS form can tell it only then. The SDK calls it
          // when it changes the flag, never for the value the form gets, so JS passing the reported
          // value back raises no new event.
          onSubmitAttemptedChange = if (hostSubmitAttempted != null) ::reportSubmitAttempted else null
        )
      }
    }
  }

  /** Whether the debug log has been told that the form cannot compose here. */
  private var loggedNoOwners = false

  init {
    orientation = VERTICAL
    addView(composeView, formLayoutParams())
  }

  private fun formLayoutParams() = LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.WRAP_CONTENT)

  /**
   * Measures the form at the width React Native gives and an unbounded height. React Native
   * starts the view at a height of 0 until JS applies the height reported here, and a
   * `ComposeView` measured against 0 would never produce one.
   */
  override fun onMeasure(widthMeasureSpec: Int, heightMeasureSpec: Int) {
    val width = MeasureSpec.getSize(widthMeasureSpec)
    // A ComposeView measured without a window throws, and React Native measures views that are not
    // in one: a layout posted before the Activity was recreated (a font size change) runs on the
    // detached view. It keeps the size it has; attached again, the ComposeView composes, asks for
    // a layout and this runs with it.
    if (!composeView.isAttachedToWindow) {
      setMeasuredDimension(width, measuredHeight)
      return
    }
    if (width <= 0) {
      super.onMeasure(widthMeasureSpec, heightMeasureSpec)
      return
    }
    composeView.measure(
      MeasureSpec.makeMeasureSpec(width, MeasureSpec.EXACTLY),
      MeasureSpec.makeMeasureSpec(0, MeasureSpec.UNSPECIFIED)
    )
    val contentHeight = composeView.measuredHeight
    setMeasuredDimension(width, contentHeight)
    reportHeight(contentHeight / resources.displayMetrics.density)
  }

  /**
   * The form tells its validity up front, on every change and `false` as it leaves, which may
   * repeat the last value; JS hears only the changes, as on iOS.
   */
  private fun reportValidity(isValid: Boolean) {
    if (reportedValidity == isValid) return
    reportedValidity = isValid
    onFormValidityChange(mapOf("isValid" to isValid))
  }

  private fun reportSubmitAttempted(attempted: Boolean) {
    reportedSubmitSeq += 1
    pendingSubmitAttempted = attempted
    flagForTheForm = attempted
    onFormSubmitAttemptedChange(mapOf("attempted" to attempted, "seq" to reportedSubmitSeq))
  }

  private fun reportHeight(height: Float) {
    // Sub-dp changes would loop: JS sets the height, Android measures again, and so on.
    if (height <= 0f || abs(height - reportedHeight) <= 0.5f) return
    reportedHeight = height
    onFormHeightChange(mapOf("height" to height.toDouble()))
  }

  /**
   * Leaves the form out, with one sentence in the debug log, where Compose would throw instead of
   * composing it. Compose needs, as of Compose UI 1.8:
   * - a lifecycle and a saved state owner found from the `ComposeView` up the tree, which
   *   `AndroidComposeView` checks when it is attached;
   * - a composition context: one an ancestor view carries, or else the window recomposer, which
   *   Compose creates on the child of `android.R.id.content` (or the window's root) and ties to the
   *   lifecycle owner found from there up, not from this view.
   * The Activity window of a React Native app has all of them on its decor view, and so does the
   * dialog window of a React Native `Modal`. This view sets no owner, neither on itself nor on a
   * window that is not its own.
   *
   * Runs before the children are attached, so adding or removing the `ComposeView` here attaches
   * it once or not at all.
   */
  override fun onAttachedToWindow() {
    val canCompose = findViewTreeLifecycleOwner() != null &&
      findViewTreeSavedStateRegistryOwner() != null &&
      (findViewTreeCompositionContext() != null || contentChild().findViewTreeLifecycleOwner() != null)
    if (canCompose && composeView.parent == null) {
      addView(composeView, formLayoutParams())
    } else if (!canCompose && composeView.parent != null) {
      removeView(composeView)
      if (!loggedNoOwners && context.isDebuggable()) {
        loggedNoOwners = true
        Log.w(TAG, "PaymentCardForm is not shown: its window has no lifecycle owner to compose it in.")
      }
    }
    super.onAttachedToWindow()
    heldFocus = composeView.hasFocus()
    observedTree = viewTreeObserver.also { it.addOnGlobalFocusChangeListener(focusListener) }
  }

  /**
   * Whether the form holds the focus of the window, as the last change of the window's focus left
   * it. Compose keeps the focus in its own view while it moves between the fields, so the window
   * hears only the focus entering and leaving the form. A form removed with the focus loses it just
   * before it is detached, without telling the window, so [onDetachedFromWindow] still sees it set.
   */
  private var heldFocus = false

  private val focusListener = ViewTreeObserver.OnGlobalFocusChangeListener { _, _ ->
    heldFocus = composeView.hasFocus()
  }

  /** The window's observer the listener is on, kept to take it off the same one. */
  private var observedTree: ViewTreeObserver? = null

  /**
   * Lets the focus go when the form leaves the window with it, instead of handing it on. Android
   * gives the focus of a removed view to the first focusable view of the window, a React Native
   * `TextInput` in a checkout, which opens the keyboard there. The window root blocks its
   * descendants only for that hand-on: the parent tells the window right after it that no view took
   * the focus, and the root is restored then, so a `TextInput` mounted in the same batch (with
   * `autoFocus`) can take the focus. Where the window hears nothing (the window going away), the
   * next turn of the main loop restores the root. Then the keyboard closes unless a field has the
   * focus by that time.
   */
  override fun onDetachedFromWindow() {
    observedTree?.takeIf { it.isAlive }?.removeOnGlobalFocusChangeListener(focusListener)
    observedTree = null
    val root = rootView as? ViewGroup
    if ((heldFocus || composeView.hasFocus()) && root != null && root !== this) {
      heldFocus = false
      letFocusGo(root)
    }
    super.onDetachedFromWindow()
  }

  /**
   * Blocks the descendants of [root] until the window reports that no view took the focus, or until
   * the next turn of the main loop, then closes the keyboard unless a field has the focus.
   */
  private fun letFocusGo(root: ViewGroup) {
    val focusability = root.descendantFocusability
    root.descendantFocusability = ViewGroup.FOCUS_BLOCK_DESCENDANTS
    val tree = root.viewTreeObserver
    var blocked = true
    lateinit var unblock: ViewTreeObserver.OnGlobalFocusChangeListener
    val restore = {
      if (blocked) {
        blocked = false
        if (root.descendantFocusability == ViewGroup.FOCUS_BLOCK_DESCENDANTS) {
          root.descendantFocusability = focusability
        }
      }
      if (tree.isAlive) tree.removeOnGlobalFocusChangeListener(unblock)
    }
    unblock = ViewTreeObserver.OnGlobalFocusChangeListener { _, _ -> restore() }
    tree.addOnGlobalFocusChangeListener(unblock)
    root.post {
      restore()
      if (root.findFocus() == null) {
        val imm = context.getSystemService(Context.INPUT_METHOD_SERVICE) as? InputMethodManager
        imm?.hideSoftInputFromWindow(root.windowToken, 0)
      }
    }
  }

  /** Where Compose creates the window recomposer: the child of `android.R.id.content`, else the root. */
  private fun contentChild(): View {
    var self: View = this
    var parent = self.parent
    while (parent is View) {
      if (parent.id == android.R.id.content) return self
      self = parent
      parent = self.parent
    }
    return self
  }

  private companion object {
    const val TAG = "GopayReactNativeSDK"
  }
}

private fun Context.isDebuggable(): Boolean =
  (applicationInfo.flags and ApplicationInfo.FLAG_DEBUGGABLE) != 0
