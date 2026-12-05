import { LegalLayout } from "../components/LegalLayout";
import { useSettings } from "../state/settings";

const CONTENT = {
  en: {
    title: "Privacy policy",
    updated: "December 2026",
    sections: [
      {
        heading: "Controller",
        body: [
          "Vercel Inc.",
          "440 N Barranca Avenue #4133, Covina, CA 91723, United States",
          "Email: hello@devcoder.is-a.dev",
        ],
      },
      {
        heading: "Short version",
        body: [
          "This is a static, client-side application. Archives you open are read by your browser, processed in a Web Worker on your device and held in memory for the current tab. The application does not upload archives, reconstructed source code or analysis results to a server. There is no account system, no analytics, no telemetry and no advertising.",
        ],
      },
      {
        heading: "Processing of archives and source code",
        body: [
          "Files are selected through the browser File API and read locally. Decompilation, bytecode analysis, deobfuscation review and project packaging run in your browser. Archive contents and reconstructed source are not transmitted to the operator or to third parties and are not written to persistent browser storage. Closing or reloading the tab discards them.",
        ],
      },
      {
        heading: "Local storage",
        body: [
          "The application can store the following entries in your browser local storage: interface preferences such as theme, language, editor settings and the selected engine under the key jardecompiler.settings.v1, and your storage choice under the key jardecompiler.consent.v1.",
          "These entries stay on your device and are not sent to the operator. They contain no archive data, no source code and no analysis results. You can delete them at any time through your browser settings or by resetting preferences in the application.",
          "If you choose essential only, preferences are kept in memory for the current tab and are not written to persistent storage.",
        ],
      },
      {
        heading: "Cookies",
        body: [
          "The application does not set tracking cookies, advertising cookies or cookies for third-party services. The storage choice notice documents local preferences and is not a tracking mechanism.",
        ],
      },
      {
        heading: "Hosting and server logs",
        body: [
          "The static files of this application are delivered by Vercel Inc. (USA) as hosting provider. When you request a page, the provider may process technical data such as IP address, date and time, requested URL, referrer, browser and operating system in server logs. This processing is necessary to deliver the site securely and reliably.",
          "The operator does not combine these logs with other data and does not use them to identify visitors. Retention periods and further details are governed by the provider configuration and the provider privacy policy. [Insert the actual retention period and, if applicable, the data processing agreement reference.]",
        ],
      },
      {
        heading: "Legal basis",
        body: [
          "Where the GDPR applies, the legal basis for hosting and security-related processing is our legitimate interest in providing a functional and secure application under Art. 6(1)(f) GDPR. The storage of optional preferences is based on your consent under Art. 6(1)(a) GDPR, which you can withdraw at any time through the storage choice in the settings.",
        ],
      },
      {
        heading: "Recipients and international transfers",
        body: [
          "The hosting provider may process connection data as a processor or independent controller. Where data is transferred outside the European Economic Area, the transfer is based on the safeguards offered by the provider. [Insert the applicable transfer mechanism, for example standard contractual clauses.]",
        ],
      },
      {
        heading: "Your rights",
        body: [
          "Subject to applicable law, you have the right to access, rectification, erasure, restriction of processing, data portability and objection. You also have the right to lodge a complaint with a data protection supervisory authority.",
          "Because archives and source code are not transmitted to the operator, the operator generally cannot provide access to them and has no way to delete them remotely. They remain in your browser until the tab is closed or reloaded.",
        ],
      },
      {
        heading: "Changes",
        body: [
          "This privacy policy may be updated when the application or the legal framework changes. The version published on this page applies.",
        ],
      },
    ],
  },
  de: {
    title: "Datenschutzerklärung",
    updated: "Dezember 2026",
    sections: [
      {
        heading: "Verantwortlicher",
        body: [
          "Vercel Inc.",
          "440 N Barranca Avenue #4133, Covina, CA 91723, USA",
          "E-Mail: hello@devcoder.is-a.dev",
        ],
      },
      {
        heading: "Kurzfassung",
        body: [
          "Dies ist eine statische, clientseitige Anwendung. Archive, die du öffnest, werden von deinem Browser gelesen, in einem Web Worker auf deinem Gerät verarbeitet und nur im Speicher des aktuellen Tabs gehalten. Die Anwendung lädt weder Archive noch rekonstruierten Quellcode oder Analyseergebnisse auf einen Server. Es gibt kein Kontosystem, keine Analytik, keine Telemetrie und keine Werbung.",
        ],
      },
      {
        heading: "Verarbeitung von Archiven und Quellcode",
        body: [
          "Dateien werden über die File API des Browsers ausgewählt und lokal gelesen. Dekompilierung, Bytecode-Analyse, Deobfuskierungsprüfung und Projekt-Paketierung laufen in deinem Browser. Archivinhalte und rekonstruierter Quellcode werden nicht an den Betreiber oder an Dritte übermittelt und nicht in dauerhaften Browserspeicher geschrieben. Beim Schließen oder Neuladen des Tabs werden sie verworfen.",
        ],
      },
      {
        heading: "Lokaler Speicher",
        body: [
          "Die Anwendung kann folgende Einträge im lokalen Speicher deines Browsers ablegen: Oberflächen-Einstellungen wie Design, Sprache, Editor-Optionen und gewählte Engine unter dem Schlüssel jardecompiler.settings.v1 sowie deine Speicher-Wahl unter dem Schlüssel jardecompiler.consent.v1.",
          "Diese Einträge bleiben auf deinem Gerät und werden nicht an den Betreiber gesendet. Sie enthalten keine Archivdaten, keinen Quellcode und keine Analyseergebnisse. Du kannst sie jederzeit über die Browsereinstellungen oder durch Zurücksetzen der Einstellungen in der Anwendung löschen.",
          "Wählst du Nur das Nötigste, bleiben Einstellungen nur im Speicher des aktuellen Tabs und werden nicht dauerhaft gespeichert.",
        ],
      },
      {
        heading: "Cookies",
        body: [
          "Die Anwendung setzt keine Tracking-Cookies, keine Werbe-Cookies und keine Cookies für Dienste Dritter. Der Hinweis zur Speicher-Wahl dokumentiert lokale Einstellungen und ist kein Tracking-Mechanismus.",
        ],
      },
      {
        heading: "Hosting und Server-Logs",
        body: [
          "Die statischen Dateien dieser Anwendung werden von Vercel Inc. (USA) als Hosting-Anbieter ausgeliefert. Beim Aufruf einer Seite kann der Anbieter technische Daten wie IP-Adresse, Datum und Uhrzeit, angeforderte URL, Referrer, Browser und Betriebssystem in Server-Logs verarbeiten. Diese Verarbeitung ist erforderlich, um die Seite sicher und zuverlässig auszuliefern.",
          "Der Betreiber führt diese Logs nicht mit anderen Daten zusammen und nutzt sie nicht zur Identifizierung von Besuchern. Speicherdauer und weitere Einzelheiten richten sich nach der Anbieter-Konfiguration und der Datenschutzerklärung des Anbieters. [Tatsächliche Speicherdauer und gegebenenfalls den Auftragsverarbeitungsvertrag ergänzen.]",
        ],
      },
      {
        heading: "Rechtsgrundlage",
        body: [
          "Soweit die DSGVO anwendbar ist, stützt sich die Verarbeitung für Hosting und Sicherheit auf unser berechtigtes Interesse an einer funktionsfähigen und sicheren Anwendung nach Art. 6 Abs. 1 lit. f DSGVO. Die Speicherung optionaler Einstellungen beruht auf deiner Einwilligung nach Art. 6 Abs. 1 lit. a DSGVO, die du jederzeit über die Speicher-Wahl in den Einstellungen widerrufen kannst.",
        ],
      },
      {
        heading: "Empfänger und internationale Übermittlungen",
        body: [
          "Der Hosting-Anbieter kann Verbindungsdaten als Auftragsverarbeiter oder eigenständiger Verantwortlicher verarbeiten. Werden Daten außerhalb des Europäischen Wirtschaftsraums übermittelt, erfolgt die Übermittlung auf Grundlage der vom Anbieter bereitgestellten Garantien. [Anwendbaren Übermittlungsmechanismus ergänzen, zum Beispiel Standardvertragsklauseln.]",
        ],
      },
      {
        heading: "Deine Rechte",
        body: [
          "Nach Maßgabe des anwendbaren Rechts hast du das Recht auf Auskunft, Berichtigung, Löschung, Einschränkung der Verarbeitung, Datenübertragbarkeit und Widerspruch. Außerdem hast du das Recht, dich bei einer Datenschutz-Aufsichtsbehörde zu beschweren.",
          "Da Archive und Quellcode nicht an den Betreiber übermittelt werden, kann der Betreiber in der Regel keinen Zugriff darauf gewähren und sie nicht aus der Ferne löschen. Sie bleiben in deinem Browser, bis der Tab geschlossen oder neu geladen wird.",
        ],
      },
      {
        heading: "Änderungen",
        body: [
          "Diese Datenschutzerklärung kann angepasst werden, wenn sich die Anwendung oder der rechtliche Rahmen ändert. Es gilt die auf dieser Seite veröffentlichte Fassung.",
        ],
      },
    ],
  },
} as const;

export function Privacy() {
  const { settings } = useSettings();
  const content = CONTENT[settings.language];
  return (
    <LegalLayout title={content.title} updated={content.updated}>
      {content.sections.map((section) => (
        <section key={section.heading}>
          <h2>{section.heading}</h2>
          {section.body.map((paragraph, index) => (
            <p key={index}>{paragraph}</p>
          ))}
        </section>
      ))}
    </LegalLayout>
  );
}
