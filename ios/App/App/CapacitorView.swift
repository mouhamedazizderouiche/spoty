import SwiftUI
import UIKit
import WebKit
import Capacitor

private final class WeakScriptMessageHandler: NSObject, WKScriptMessageHandler {
    weak var delegate: WKScriptMessageHandler?

    init(delegate: WKScriptMessageHandler) {
        self.delegate = delegate
    }

    func userContentController(
        _ userContentController: WKUserContentController,
        didReceive message: WKScriptMessage
    ) {
        delegate?.userContentController(userContentController, didReceive: message)
    }
}

/// Custom Capacitor Bridge ViewController that hosts a dedicated native WKWebView
/// for the official YouTube IFrame Player with a valid HTTPS bundle-ID baseURL
/// (`https://com.spoty.music`). This guarantees iOS WebKit sends the real HTTP
/// Referer header required by YouTube's Embedded Player API (fixing Error 153
/// caused by Capacitor's `capacitor://` custom URL scheme).
public final class SpotyBridgeViewController: CAPBridgeViewController, WKScriptMessageHandler, WKNavigationDelegate {
    private var ytWebView: WKWebView?
    private var ytPageLoaded = false
    private var pendingVideoId: String?
    private var pendingForceRecreate = false
    private var pendingVolume: Int?
    private var pendingRate: Double?

    private var appOrigin: String {
        let bundleId = Bundle.main.bundleIdentifier ?? "com.spoty.music"
        return "https://\(bundleId)"
    }

    override public func capacitorDidLoad() {
        super.capacitorDidLoad()
        if let mainWebView = self.webView {
            mainWebView.configuration.userContentController.add(
                WeakScriptMessageHandler(delegate: self),
                name: "spotyYouTube"
            )
        }
    }

    override public func viewDidLoad() {
        super.viewDidLoad()
        setupNativeYouTubeWebView()
    }

    private func setupNativeYouTubeWebView() {
        guard ytWebView == nil else { return }

        let config = WKWebViewConfiguration()
        config.allowsInlineMediaPlayback = true
        config.allowsAirPlayForMediaPlayback = true
        config.allowsPictureInPictureMediaPlayback = true
        config.mediaTypesRequiringUserActionForPlayback = []
        config.preferences.isElementFullscreenEnabled = true
        config.userContentController.add(
            WeakScriptMessageHandler(delegate: self),
            name: "spotyYtInternal"
        )

        let playerWebView = WKWebView(frame: .zero, configuration: config)
        playerWebView.navigationDelegate = self
        playerWebView.isOpaque = false
        playerWebView.backgroundColor = .black
        playerWebView.scrollView.isScrollEnabled = false
        playerWebView.scrollView.bounces = false
        playerWebView.scrollView.contentInsetAdjustmentBehavior = .never
        playerWebView.layer.cornerRadius = 10
        playerWebView.layer.masksToBounds = true
        playerWebView.isHidden = true

        self.view.addSubview(playerWebView)
        self.ytWebView = playerWebView

        let html = makeYouTubePlayerHTML(origin: appOrigin)
        playerWebView.loadHTMLString(html, baseURL: URL(string: appOrigin))
    }

    public func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        guard webView === ytWebView else { return }
        ytPageLoaded = true
        if let vid = pendingVideoId {
            loadVideoInPlayer(vid)
        }
    }

    public func userContentController(
        _ userContentController: WKUserContentController,
        didReceive message: WKScriptMessage
    ) {
        if message.name == "spotyYouTube" {
            handleCommandFromApp(message.body)
        } else if message.name == "spotyYtInternal" {
            forwardEventToApp(message.body)
        }
    }

    private func handleCommandFromApp(_ body: Any) {
        guard let dict = body as? [String: Any],
              let action = dict["action"] as? String else { return }

        DispatchQueue.main.async { [weak self] in
            guard let self = self else { return }
            if self.ytWebView == nil {
                self.setupNativeYouTubeWebView()
            }

            switch action {
            case "load":
                if let vid = dict["videoId"] as? String {
                    let safeId = self.sanitizeVideoId(vid)
                    guard !safeId.isEmpty else { return }
                    self.pendingVideoId = safeId
                    self.pendingForceRecreate = (dict["forceRecreate"] as? NSNumber)?.boolValue ?? false
                    if let vol = (dict["volume"] as? NSNumber)?.intValue {
                        self.pendingVolume = vol
                    }
                    if let rate = (dict["rate"] as? NSNumber)?.doubleValue {
                        self.pendingRate = rate
                    }
                    if self.ytPageLoaded {
                        self.loadVideoInPlayer(safeId, forceRecreate: self.pendingForceRecreate)
                    }
                }
            case "play":
                self.ytWebView?.evaluateJavaScript("window.__spotyPlay && window.__spotyPlay();", completionHandler: nil)
            case "pause":
                self.ytWebView?.evaluateJavaScript("window.__spotyPause && window.__spotyPause();", completionHandler: nil)
            case "stop":
                self.pendingVideoId = nil
                self.ytWebView?.evaluateJavaScript("window.__spotyStop && window.__spotyStop();", completionHandler: nil)
                self.ytWebView?.isHidden = true
            case "seek":
                if let sec = (dict["seconds"] as? NSNumber)?.doubleValue, sec.isFinite {
                    self.ytWebView?.evaluateJavaScript("window.__spotySeek && window.__spotySeek(\(max(0, sec)));", completionHandler: nil)
                }
            case "volume":
                if let vol = (dict["volume"] as? NSNumber)?.intValue {
                    let clamped = max(0, min(100, vol))
                    self.pendingVolume = clamped
                    self.ytWebView?.evaluateJavaScript("window.__spotyVolume && window.__spotyVolume(\(clamped));", completionHandler: nil)
                }
            case "rate":
                if let rate = (dict["rate"] as? NSNumber)?.doubleValue, rate.isFinite {
                    self.pendingRate = rate
                    self.ytWebView?.evaluateJavaScript("window.__spotyRate && window.__spotyRate(\(rate));", completionHandler: nil)
                }
            case "frame":
                let visible = (dict["visible"] as? NSNumber)?.boolValue ?? false
                let x = (dict["x"] as? NSNumber)?.doubleValue ?? 0
                let y = (dict["y"] as? NSNumber)?.doubleValue ?? 0
                let width = (dict["width"] as? NSNumber)?.doubleValue ?? 0
                let height = (dict["height"] as? NSNumber)?.doubleValue ?? 0
                if visible && width >= 40 && height >= 40 {
                    self.ytWebView?.frame = CGRect(x: x, y: y, width: width, height: height)
                    self.ytWebView?.isHidden = false
                    if let playerView = self.ytWebView {
                        self.view.bringSubviewToFront(playerView)
                    }
                } else {
                    self.ytWebView?.isHidden = true
                }
            default:
                break
            }
        }
    }

    private func loadVideoInPlayer(_ safeId: String, forceRecreate: Bool = false) {
        let vol = pendingVolume ?? 100
        let rate = pendingRate ?? 1.0
        let recreateFlag = forceRecreate ? "true" : "false"
        let js = "window.__spotyLoad && window.__spotyLoad('\(safeId)', \(vol), \(rate), \(recreateFlag));"
        ytWebView?.evaluateJavaScript(js, completionHandler: nil)
    }

    private func forwardEventToApp(_ body: Any) {
        guard JSONSerialization.isValidJSONObject(body),
              let data = try? JSONSerialization.data(withJSONObject: body, options: []),
              let jsonString = String(data: data, encoding: .utf8) else { return }

        DispatchQueue.main.async { [weak self] in
            self?.webView?.evaluateJavaScript(
                "window.dispatchEvent(new CustomEvent('spoty-yt-event', { detail: \(jsonString) }));",
                completionHandler: nil
            )
        }
    }

    private func sanitizeVideoId(_ raw: String) -> String {
        let allowed = CharacterSet(charactersIn: "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789_-")
        return String(raw.unicodeScalars.filter { allowed.contains($0) })
    }

    private func makeYouTubePlayerHTML(origin: String) -> String {
        return """
        <!DOCTYPE html>
        <html>
        <head>
          <meta charset="utf-8" />
          <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
          <meta name="referrer" content="strict-origin-when-cross-origin" />
          <style>
            html, body, #player {
              margin: 0;
              padding: 0;
              width: 100%;
              height: 100%;
              background: #000000;
              overflow: hidden;
            }
            iframe {
              width: 100%;
              height: 100%;
              border: 0;
            }
          </style>
        </head>
        <body>
          <div id="player"></div>
          <script src="https://www.youtube.com/iframe_api"></script>
          <script>
            var player = null;
            var ready = false;
            var pendingId = null;
            var pendingVol = 100;
            var pendingRate = 1;
            var timer = null;
            var ORIGIN = '\(origin)';

            function emit(payload) {
              try {
                window.webkit.messageHandlers.spotyYtInternal.postMessage(payload);
              } catch (e) {}
            }

            function ensureTimer() {
              if (timer) clearInterval(timer);
              timer = setInterval(function() {
                if (!player || !ready) return;
                try {
                  var t = player.getCurrentTime();
                  var d = player.getDuration();
                  emit({
                    type: 'time',
                    currentTime: Number.isFinite(t) ? t : 0,
                    duration: Number.isFinite(d) ? d : 0
                  });
                } catch (e) {}
              }, 300);
            }

            function createOrLoad(vid, forceRecreate) {
              pendingId = vid;
              if (!window.YT || !window.YT.Player) return;
              if (!forceRecreate && player && ready && typeof player.loadVideoById === 'function') {
                player.loadVideoById(vid);
                player.setVolume(pendingVol);
                player.setPlaybackRate(pendingRate);
                player.playVideo();
                return;
              }
              if (player) {
                try { player.destroy(); } catch (e) {}
                player = null;
                ready = false;
              }
              var root = document.getElementById('player');
              root.innerHTML = '<div id="yt-host" style="width:100%;height:100%"></div>';
              player = new YT.Player('yt-host', {
                videoId: vid,
                width: '100%',
                height: '100%',
                playerVars: {
                  autoplay: 1,
                  playsinline: 1,
                  rel: 0,
                  modestbranding: 1,
                  enablejsapi: 1,
                  origin: ORIGIN,
                  widget_referrer: ORIGIN + '/'
                },
                events: {
                  onReady: function(ev) {
                    ready = true;
                    try {
                      var iframe = ev.target.getIframe && ev.target.getIframe();
                      if (iframe) {
                        iframe.setAttribute('referrerpolicy', 'strict-origin-when-cross-origin');
                        iframe.setAttribute('allow', 'autoplay; encrypted-media; picture-in-picture');
                      }
                    } catch (e) {}
                    ev.target.setVolume(pendingVol);
                    ev.target.setPlaybackRate(pendingRate);
                    emit({ type: 'ready' });
                    if (pendingId && pendingId !== vid) {
                      ev.target.loadVideoById(pendingId);
                    }
                    ev.target.playVideo();
                    ensureTimer();
                  },
                  onStateChange: function(ev) {
                    var d = 0;
                    try { d = ev.target.getDuration() || 0; } catch (e) {}
                    emit({ type: 'stateChange', state: ev.data, duration: Number.isFinite(d) ? d : 0 });
                  },
                  onError: function(ev) {
                    emit({ type: 'error', code: ev.data });
                  }
                }
              });
            }

            function onYouTubeIframeAPIReady() {
              if (pendingId) {
                createOrLoad(pendingId);
              }
            }

            window.__spotyLoad = function(vid, vol, rate, forceRecreate) {
              if (typeof vol === 'number') pendingVol = vol;
              if (typeof rate === 'number') pendingRate = rate;
              createOrLoad(vid, Boolean(forceRecreate));
            };
            window.__spotyPlay = function() {
              if (player && ready) player.playVideo();
            };
            window.__spotyPause = function() {
              if (player && ready) player.pauseVideo();
            };
            window.__spotyStop = function() {
              pendingId = null;
              if (timer) { clearInterval(timer); timer = null; }
              if (player && ready) player.stopVideo();
            };
            window.__spotySeek = function(sec) {
              if (player && ready) player.seekTo(sec, true);
            };
            window.__spotyVolume = function(v) {
              pendingVol = v;
              if (player && ready) player.setVolume(v);
            };
            window.__spotyRate = function(r) {
              pendingRate = r;
              if (player && ready) player.setPlaybackRate(r);
            };
          </script>
        </body>
        </html>
        """
    }
}

public struct CapacitorView: UIViewControllerRepresentable {
    public func makeUIViewController(context: Context) -> CAPBridgeViewController {
        SpotyBridgeViewController()
    }

    public func updateUIViewController(_ vc: CAPBridgeViewController, context: Context) {}
}
