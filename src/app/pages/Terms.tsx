import { LegalLayout } from "../components/LegalLayout";
import { useSettings } from "../state/settings";

const CONTENT = {
  en: {
    title: "Terms of use",
    updated: "December 2026",
    sections: [
      {
        heading: "Scope",
        body: [
          "These terms apply to the use of the JarDecompiler web application. By using the application, you agree to these terms. If you do not agree, do not use the application.",
        ],
      },
      {
        heading: "Description of the service",
        body: [
          "JarDecompiler is a free, browser-based tool that reads Java archives and class files, reconstructs source code, reports static obfuscation signals and packages a downloadable project. Processing happens on your device. The application is provided as a convenience for reading, auditing and learning.",
        ],
      },
      {
        heading: "Your responsibilities",
        body: [
          "You may only load files that you are legally allowed to inspect. Decompilation can be restricted by copyright law, licence terms or contracts. You are responsible for checking whether your use is permitted in your jurisdiction and under the applicable licence.",
          "You must not use the application to infringe rights, to circumvent technical protection measures where this is unlawful, or to distribute decompiled material without the necessary permission.",
        ],
      },
      {
        heading: "No professional advice",
        body: [
          "The application and its reports are technical tools, not legal, security or compliance advice. Findings about obfuscation, suspicious strings or network usage are heuristic and may be incomplete or wrong. Do not base security decisions solely on this output.",
        ],
      },
      {
        heading: "Availability and changes",
        body: [
          "The application is provided as-is and may be changed, limited or discontinued at any time. There is no guarantee of uninterrupted availability, error-free operation or compatibility with every archive or browser. [Insert any additional availability commitments that apply.]",
        ],
      },
      {
        heading: "Warranty and liability",
        body: [
          "To the extent permitted by law, the operator provides the application without warranties of any kind, express or implied, including fitness for a particular purpose and non-infringement.",
          "The operator is liable without limitation for intent and gross negligence and for injury to life, body or health. For slight negligence, liability is limited to foreseeable damage typical for this kind of service, and only for breach of essential contractual obligations. Liability under mandatory statutory provisions remains unaffected. [Adapt this clause to the applicable jurisdiction and obtain legal review.]",
        ],
      },
      {
        heading: "Intellectual property",
        body: [
          "The interface, original text and original code of the application are protected by copyright. Files that you load and the output generated from them remain subject to the rights of their respective owners. The operator does not grant any licence to third-party code contained in loaded archives.",
        ],
      },
      {
        heading: "Third-party components",
        body: [
          "The application uses open-source libraries, including React, TypeScript, Vite, Monaco Editor, fflate and Lucide. Their respective licences apply. A reconstruction may include source that references libraries not contained in the loaded archive; those libraries are not distributed with the application.",
        ],
      },
      {
        heading: "Governing law",
        body: [
          "These terms are governed by the law of [applicable jurisdiction], excluding the United Nations Convention on Contracts for the International Sale of Goods. Mandatory consumer protection provisions of your country of residence remain unaffected. [Insert the chosen jurisdiction and obtain legal review.]",
        ],
      },
      {
        heading: "Severability",
        body: [
          "If a provision of these terms is invalid or unenforceable, the remaining provisions remain in effect. The invalid provision is replaced by a valid provision that comes closest to its intended purpose.",
        ],
      },
    ],
  },
  de: {
    title: "Nutzungsbedingungen",
    updated: "Dezember 2026",
    sections: [
      {
        heading: "Geltungsbereich",
        body: [
          "Diese Bedingungen gelten für die Nutzung der Webanwendung JarDecompiler. Mit der Nutzung der Anwendung stimmst du diesen Bedingungen zu. Wenn du nicht zustimmst, nutze die Anwendung nicht.",
        ],
      },
      {
        heading: "Leistungsbeschreibung",
        body: [
          "JarDecompiler ist ein kostenloses, browserbasiertes Werkzeug, das Java-Archive und Klassendateien liest, Quellcode rekonstruiert, statische Hinweise auf Verschleierung meldet und ein herunterladbares Projekt packt. Die Verarbeitung erfolgt auf deinem Gerät. Die Anwendung wird als Hilfe zum Lesen, Prüfen und Lernen bereitgestellt.",
        ],
      },
      {
        heading: "Deine Pflichten",
        body: [
          "Du darfst nur Dateien laden, die du rechtlich prüfen darfst. Die Dekompilierung kann durch Urheberrecht, Lizenzbedingungen oder Verträge eingeschränkt sein. Du bist dafür verantwortlich, ob deine Nutzung nach dem anwendbaren Recht und der jeweiligen Lizenz erlaubt ist.",
          "Du darfst die Anwendung nicht nutzen, um Rechte zu verletzen, technische Schutzmaßnahmen rechtswidrig zu umgehen oder dekompiliertes Material ohne die erforderliche Erlaubnis zu verbreiten.",
        ],
      },
      {
        heading: "Keine professionelle Beratung",
        body: [
          "Die Anwendung und ihre Berichte sind technische Werkzeuge, keine rechtliche, sicherheitsbezogene oder compliancebezogene Beratung. Hinweise zu Verschleierung, verdächtigen Strings oder Netzwerknutzung sind heuristisch und können unvollständig oder falsch sein. Sicherheitsentscheidungen dürfen nicht allein auf diese Ausgaben gestützt werden.",
        ],
      },
      {
        heading: "Verfügbarkeit und Änderungen",
        body: [
          "Die Anwendung wird so bereitgestellt, wie sie ist, und kann jederzeit geändert, eingeschränkt oder eingestellt werden. Es besteht keine Garantie auf ununterbrochene Verfügbarkeit, fehlerfreien Betrieb oder Kompatibilität mit jedem Archiv und jedem Browser. [Zusätzliche Verfügbarkeitszusagen ergänzen, falls zutreffend.]",
        ],
      },
      {
        heading: "Gewährleistung und Haftung",
        body: [
          "Soweit gesetzlich zulässig, stellt der Betreiber die Anwendung ohne Gewährleistung jeglicher Art bereit, ausdrücklich oder stillschweigend, einschließlich Eignung für einen bestimmten Zweck und Nichtverletzung von Rechten.",
          "Der Betreiber haftet unbeschränkt für Vorsatz und grobe Fahrlässigkeit sowie für die Verletzung von Leben, Körper oder Gesundheit. Bei leichter Fahrlässigkeit ist die Haftung auf den vorhersehbaren, für diese Art von Leistung typischen Schaden begrenzt und nur bei Verletzung wesentlicher Vertragspflichten gegeben. Zwingende gesetzliche Vorschriften bleiben unberührt. [Diese Klausel an das anwendbare Recht anpassen und rechtlich prüfen lassen.]",
        ],
      },
      {
        heading: "Urheberrecht",
        body: [
          "Oberfläche, Originaltexte und Originalcode der Anwendung sind urheberrechtlich geschützt. Dateien, die du lädst, und die daraus erzeugten Ausgaben bleiben den Rechten ihrer jeweiligen Inhaber unterworfen. Der Betreiber erteilt keine Lizenz an fremdem Code, der in geladenen Archiven enthalten ist.",
        ],
      },
      {
        heading: "Komponenten Dritter",
        body: [
          "Die Anwendung nutzt Open-Source-Bibliotheken, darunter React, TypeScript, Vite, Monaco Editor, fflate und Lucide. Es gelten die jeweiligen Lizenzen. Eine Rekonstruktion kann Quellcode enthalten, der Bibliotheken referenziert, die nicht im geladenen Archiv enthalten sind; diese Bibliotheken werden mit der Anwendung nicht verteilt.",
        ],
      },
      {
        heading: "Anwendbares Recht",
        body: [
          "Diese Bedingungen unterliegen dem Recht von [anwendbare Rechtsordnung], unter Ausschluss des UN-Kaufrechts. Zwingende Verbraucherschutzvorschriften deines Wohnsitzlandes bleiben unberührt. [Gewählte Rechtsordnung eintragen und rechtlich prüfen lassen.]",
        ],
      },
      {
        heading: "Salvatorische Klausel",
        body: [
          "Ist eine Bestimmung dieser Bedingungen unwirksam oder undurchführbar, bleiben die übrigen Bestimmungen wirksam. Die unwirksame Bestimmung wird durch eine wirksame Regelung ersetzt, die dem verfolgten Zweck am nächsten kommt.",
        ],
      },
    ],
  },
} as const;

export function Terms() {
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
