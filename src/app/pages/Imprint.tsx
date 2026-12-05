import { LegalLayout } from "../components/LegalLayout";
import { useSettings } from "../state/settings";

const CONTENT = {
  en: {
    title: "Imprint",
    updated: "December 2026",
    sections: [
      {
        heading: "Provider information",
        body: [
          "Information pursuant to the applicable provider identification rules:",
          "Operator: Vercel Inc.",
          "Address: 440 N Barranca Avenue #4133, Covina, CA 91723, United States",
        ],
      },
      {
        heading: "Contact",
        body: ["Email: hello@devcoder.is-a.dev"],
      },
      {
        heading: "Responsible for editorial content",
        body: ["Vercel Inc., 440 N Barranca Avenue #4133, Covina, CA 91723, United States"],
      },
      {
        heading: "Consumer dispute resolution",
        body: [
          "We are not obliged and not willing to participate in dispute resolution proceedings before a consumer arbitration board unless participation is required by law. [Adjust this statement to match the applicable jurisdiction.]",
        ],
      },
      {
        heading: "Liability for content",
        body: [
          "The content of this application was created with reasonable care. We do not guarantee that all content is complete, current or accurate at all times. As the operator, we are responsible for our own content under general law. We are not obliged to monitor transmitted or stored third-party information or to investigate circumstances that indicate unlawful activity.",
        ],
      },
      {
        heading: "Liability for links",
        body: [
          "This application may contain links to external websites. We have no influence over their content and therefore cannot assume liability for it. The respective provider or operator is responsible for the content of linked pages. Linked pages were checked for possible legal violations at the time of linking. Permanent monitoring is not reasonable without concrete evidence of a violation. If we become aware of unlawful content, we will remove the affected links.",
        ],
      },
      {
        heading: "Copyright",
        body: [
          "The interface, original text and original code of this application are protected by copyright. Reproduction, adaptation or distribution outside the scope permitted by law requires prior written consent.",
          "Archives and source code that you load into this application remain the property of their respective rights holders. The operator does not claim ownership of decompiled output.",
        ],
      },
      {
        heading: "Hosting",
        body: [
          "This application is delivered as a static site through Vercel Inc. (USA), which acts as the hosting provider. The provider may process technical connection data in server logs. See the privacy policy for details.",
        ],
      },
    ],
  },
  de: {
    title: "Impressum",
    updated: "Dezember 2026",
    sections: [
      {
        heading: "Anbieterkennzeichnung",
        body: [
          "Angaben nach den anwendbaren Pflichten zur Anbieterkennzeichnung:",
          "Betreiber: Vercel Inc.",
          "Anschrift: 440 N Barranca Avenue #4133, Covina, CA 91723, USA",
        ],
      },
      {
        heading: "Kontakt",
        body: ["E-Mail: hello@devcoder.is-a.dev"],
      },
      {
        heading: "Verantwortlich für redaktionelle Inhalte",
        body: ["Vercel Inc., 440 N Barranca Avenue #4133, Covina, CA 91723, USA"],
      },
      {
        heading: "Verbraucherstreitbeilegung",
        body: [
          "Wir sind nicht verpflichtet und nicht bereit, an Streitbeilegungsverfahren vor einer Verbraucherschlichtungsstelle teilzunehmen, sofern eine Teilnahme nicht gesetzlich vorgeschrieben ist. [Diese Aussage an das anwendbare Recht anpassen.]",
        ],
      },
      {
        heading: "Haftung für Inhalte",
        body: [
          "Die Inhalte dieser Anwendung wurden mit angemessener Sorgfalt erstellt. Eine Gewähr für Vollständigkeit, Aktualität und Richtigkeit aller Inhalte wird nicht übernommen. Als Betreiber sind wir für eigene Inhalte nach den allgemeinen Gesetzen verantwortlich. Eine Pflicht zur Überwachung übermittelter oder gespeicherter fremder Informationen oder zur Erforschung von Umständen, die auf eine rechtswidrige Handlung hinweisen, besteht nicht.",
        ],
      },
      {
        heading: "Haftung für Links",
        body: [
          "Diese Anwendung kann Links zu externen Websites enthalten. Auf deren Inhalte haben wir keinen Einfluss und übernehmen daher keine Haftung. Für die Inhalte verlinkter Seiten ist der jeweilige Anbieter oder Betreiber verantwortlich. Verlinkte Seiten wurden zum Zeitpunkt der Verlinkung auf mögliche Rechtsverstöße geprüft. Eine dauerhafte Überwachung ist ohne konkrete Anhaltspunkte nicht zumutbar. Werden uns Rechtsverstöße bekannt, entfernen wir die betroffenen Links.",
        ],
      },
      {
        heading: "Urheberrecht",
        body: [
          "Oberfläche, Originaltexte und Originalcode dieser Anwendung sind urheberrechtlich geschützt. Vervielfältigung, Bearbeitung oder Verbreitung außerhalb der gesetzlich erlaubten Grenzen bedürfen der vorherigen schriftlichen Zustimmung.",
          "Archive und Quellcode, die du in diese Anwendung lädst, bleiben Eigentum der jeweiligen Rechteinhaber. Der Betreiber erhebt keinen Anspruch auf dekompilierte Ausgaben.",
        ],
      },
      {
        heading: "Hosting",
        body: [
          "Diese Anwendung wird als statische Website über Vercel Inc. (USA) bereitgestellt, die als Hosting-Anbieter auftritt. Der Anbieter kann technische Verbindungsdaten in Server-Logs verarbeiten. Einzelheiten stehen in der Datenschutzerklärung.",
        ],
      },
    ],
  },
} as const;

export function Imprint() {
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
