# Changelog

## [0.27.4](https://github.com/wera-jobs/wera-extension/compare/wera-extension-v0.27.3...wera-extension-v0.27.4) (2026-12-28)


### Bug Fixes

* **autofill:** put the country code in a phone on a form abroad ([#414](https://github.com/wera-jobs/wera-extension/issues/414)) ([b0b6467](https://github.com/wera-jobs/wera-extension/commit/b0b6467fcdaf224498a781ede677824129842488))
* **panel:** make room on pages with a full-width root ([#422](https://github.com/wera-jobs/wera-extension/issues/422)) ([ac3ea99](https://github.com/wera-jobs/wera-extension/commit/ac3ea990c20005473ff2b50f1e375b52b23b1ae3))
* **panel:** never call an account step complete, and name the quick skill count for what it is ([#423](https://github.com/wera-jobs/wera-extension/issues/423), [#430](https://github.com/wera-jobs/wera-extension/issues/430)) ([0340d97](https://github.com/wera-jobs/wera-extension/commit/0340d97898b6b9c337fb0a42398e297397b800d1))
* what was left of [#414](https://github.com/wera-jobs/wera-extension/issues/414), [#422](https://github.com/wera-jobs/wera-extension/issues/422), [#423](https://github.com/wera-jobs/wera-extension/issues/423) and [#430](https://github.com/wera-jobs/wera-extension/issues/430) ([b3cf611](https://github.com/wera-jobs/wera-extension/commit/b3cf611d33dfaa1633d55e5e952fd73e7216844a))

## [0.27.3](https://github.com/wera-jobs/wera-extension/compare/wera-extension-v0.27.2...wera-extension-v0.27.3) (2026-12-28)


### Bug Fixes

* **autofill:** answer only questions about work from years of experience, and only degrees from a degree ([#486](https://github.com/wera-jobs/wera-extension/issues/486), [#487](https://github.com/wera-jobs/wera-extension/issues/487)) ([e31e111](https://github.com/wera-jobs/wera-extension/commit/e31e1118afcbd559d838e9293b0c23ca6e0a6f5c))
* **autofill:** read German start dates, pay with a bonus, and mark queued jobs sent ([#493](https://github.com/wera-jobs/wera-extension/issues/493)) ([39d5420](https://github.com/wera-jobs/wera-extension/commit/39d542088992dc9a89abde029952f9a62142c2ef))
* **autofill:** read written and day-first dates, and never deny a past employer with a similar name ([#489](https://github.com/wera-jobs/wera-extension/issues/489), [#490](https://github.com/wera-jobs/wera-extension/issues/490)) ([b1e9688](https://github.com/wera-jobs/wera-extension/commit/b1e9688e68fff6e386a7c72de4d244c5ae00cc86))
* **autofill:** stop reading New Mexico as Mexico and British Columbia as the UK ([#488](https://github.com/wera-jobs/wera-extension/issues/488)) ([d6f0419](https://github.com/wera-jobs/wera-extension/commit/d6f04198a7a19a200897a188032586f3110b2365))
* December 27 review ([934728d](https://github.com/wera-jobs/wera-extension/commit/934728df67e789fa2c8989501ad9933fad391dcc))
* **panel:** offer no Autofill on a posting that says it is closed ([#491](https://github.com/wera-jobs/wera-extension/issues/491)) ([33979f2](https://github.com/wera-jobs/wera-extension/commit/33979f23e22257069087849bd3cc40cac67b7071))
* **undo:** say when a site kept the file ([#492](https://github.com/wera-jobs/wera-extension/issues/492)) ([772fb2f](https://github.com/wera-jobs/wera-extension/commit/772fb2f46be0a475c1f009f7f4c4e2b76d0b4bea))

## [0.27.2](https://github.com/wera-jobs/wera-extension/compare/wera-extension-v0.27.1...wera-extension-v0.27.2) (2026-12-24)


### Bug Fixes

* **answers:** keep a saved answer to the subject it was given for ([fde7ca2](https://github.com/wera-jobs/wera-extension/commit/fde7ca292522b43570d224b579fce92a634c7588)), refs [#439](https://github.com/wera-jobs/wera-extension/issues/439)
* application form fixes from the Dec 24 hands-on test ([5dd6128](https://github.com/wera-jobs/wera-extension/commit/5dd6128cf105b5e784234e634b60967d42508e06))
* **autofill:** survive pages that redraw, close lists or open popups while filling ([c4413a0](https://github.com/wera-jobs/wera-extension/commit/c4413a07f1807493dcd07a934c801645de61fb03))
* **classify:** understand more wordings of work rights, address, degree and place questions ([b6a9af1](https://github.com/wera-jobs/wera-extension/commit/b6a9af183671e9740365e36fd5e98a0c82b3c6d3))
* **content:** settle employer, degree and place questions only when sure ([e064f84](https://github.com/wera-jobs/wera-extension/commit/e064f849a854db92782ad9006cb242d1747cb6d0))
* December audit, batch 1 ([ee28a3c](https://github.com/wera-jobs/wera-extension/commit/ee28a3c264dc8e4e82435988ae7de84001eaef00))
* **fields:** read choice questions, labels and required marks the way each form draws them ([600bf56](https://github.com/wera-jobs/wera-extension/commit/600bf5692e9c77ac40a784eae3a6a57c63e9573b))
* **fill:** write whole dates in number-only date boxes ([a03537b](https://github.com/wera-jobs/wera-extension/commit/a03537be15b06e900cc54d98f5d56286054a02ef)), refs [#444](https://github.com/wera-jobs/wera-extension/issues/444)
* **jobs:** tell a second posting on a site from the first, and work rights by country ([c1ef7fb](https://github.com/wera-jobs/wera-extension/commit/c1ef7fb964b3b6650b44480ad3b56d8538934616))
* **linkedin:** Tailor resume saves the job and tailors at once ([102e5a5](https://github.com/wera-jobs/wera-extension/commit/102e5a59465d0ccc4df0d82a3fb121c6b3e67da6)), refs [#446](https://github.com/wera-jobs/wera-extension/issues/446)
* **match:** never pick a higher clearance, another state's city or a wrong month ([155062e](https://github.com/wera-jobs/wera-extension/commit/155062eb91af8ef23a9454aa122b878a44f03bca)), refs [#443](https://github.com/wera-jobs/wera-extension/issues/443)
* **match:** pick visa statuses, degrees and sources by meaning, and shape dates and phones to the box ([3d3b9dc](https://github.com/wera-jobs/wera-extension/commit/3d3b9dc12cbeebc57b22c4449a8dc8389ce0efe9))
* **panel:** follow the person's edits and count what the page already answered ([fe162d9](https://github.com/wera-jobs/wera-extension/commit/fe162d9b0af109f923f47935c8c2e9ecae2e5546))
* second batch from the December 23 audit ([8309775](https://github.com/wera-jobs/wera-extension/commit/83097757d682dc24cf77e2d24fae919c25cf375e))
* **sites:** fill Paylocity, Workable, Breezy and Greenhouse employment blocks correctly ([913cea1](https://github.com/wera-jobs/wera-extension/commit/913cea1d571428ab7e21bb77f6457d6396f86f72))
* **storage:** keep each tab's state under its own key ([ca03223](https://github.com/wera-jobs/wera-extension/commit/ca03223ce4260672c4b296f8dea4599e05489243)), refs [#448](https://github.com/wera-jobs/wera-extension/issues/448)
* **undo:** leave what the person changed, and report only Wera's own fills ([303db56](https://github.com/wera-jobs/wera-extension/commit/303db56a28a9cce456711d8c168474047a2d43a1))
* **watch:** an incomplete application is not a submitted one ([2de7042](https://github.com/wera-jobs/wera-extension/commit/2de7042b9ae37cb724c12d20581d4962128e76fb)), refs [#441](https://github.com/wera-jobs/wera-extension/issues/441)

## [0.27.1](https://github.com/wera-jobs/wera-extension/compare/wera-extension-v0.27.0...wera-extension-v0.27.1) (2026-12-17)


### Bug Fixes

* **assist:** open the picker when /wera is typed in a rich-text box ([e18cdf8](https://github.com/wera-jobs/wera-extension/commit/e18cdf85dc50052ffdb50bd1849be438bc03e1f6)), refs [#427](https://github.com/wera-jobs/wera-extension/issues/427)
* **autofill,panel:** keep job-site passwords on 401 sign-in, fix /wera position, readonly comboboxes, Queue Review, and Workday/match regressions ([f96f094](https://github.com/wera-jobs/wera-extension/commit/f96f0941bebd6d9216f1c8b227748f66343f3638))
* **autofill,panel:** v0.27.1 swarm patch ([#386](https://github.com/wera-jobs/wera-extension/issues/386)-[#390](https://github.com/wera-jobs/wera-extension/issues/390)) ([bcb02e5](https://github.com/wera-jobs/wera-extension/commit/bcb02e556e48a8220fea1df9ab23c575829b7a29))
* **autofill:** answer 'employed by &lt;company&gt;' from the resume ([a69f911](https://github.com/wera-jobs/wera-extension/commit/a69f9111d61cdeb84fea1b135d27e7c02f9ea926)), refs [#403](https://github.com/wera-jobs/wera-extension/issues/403)
* **autofill:** collect Workable's Yes/No questions ([f282464](https://github.com/wera-jobs/wera-extension/commit/f282464c062c75045cea13a54bd5d599b80df91b)), refs [#417](https://github.com/wera-jobs/wera-extension/issues/417)
* **autofill:** fill a phone box that shows only its picker's dial code ([96b5eac](https://github.com/wera-jobs/wera-extension/commit/96b5eac83063fcf16ae31de93046f9ca6b6b7eea)), refs [#418](https://github.com/wera-jobs/wera-extension/issues/418)
* **autofill:** fill dates in the order the label asks ([6d38dcc](https://github.com/wera-jobs/wera-extension/commit/6d38dcc3f3e9899c431dc74f24edc04ab20b6ca6)), refs [#408](https://github.com/wera-jobs/wera-extension/issues/408)
* **autofill:** know a job abroad from its city, title or AI read ([48f4542](https://github.com/wera-jobs/wera-extension/commit/48f454258e651ed61beee9bd516d5a53fad8b3d4))
* **autofill:** leave UK ethnicity backgrounds and read cisgender choices ([9267d6b](https://github.com/wera-jobs/wera-extension/commit/9267d6bed69f918bb4cb666202d0084fc1147e51))
* **autofill:** never pick a town named for the user's state ([e762601](https://github.com/wera-jobs/wera-extension/commit/e762601c69e95cfca6a9696dd656d0b3e5d4a180)), refs [#406](https://github.com/wera-jobs/wera-extension/issues/406)
* **autofill:** read address parts, name pronunciation and other links ([472a53b](https://github.com/wera-jobs/wera-extension/commit/472a53bf9d5b09f63cede39acc040884f4de0662))
* **autofill:** read Personio's required marks, trim typed answers ([78fe27c](https://github.com/wera-jobs/wera-extension/commit/78fe27c9e02e2e92f2896dfb69f313499e6f68f2)), refs [#423](https://github.com/wera-jobs/wera-extension/issues/423)
* **background:** never give a tab another company's saved job ([a27e9df](https://github.com/wera-jobs/wera-extension/commit/a27e9df8ea7e88f8811af82b70dd19a8d39bc478)), refs [#424](https://github.com/wera-jobs/wera-extension/issues/424)
* **background:** open Wera on install and when the icon can't show the panel ([9f29086](https://github.com/wera-jobs/wera-extension/commit/9f290867a32ffb2ec240aa4e9eae6237bd2e4f9d)), refs [#396](https://github.com/wera-jobs/wera-extension/issues/396)
* **background:** sign out when the server refuses this browser's key ([d082b22](https://github.com/wera-jobs/wera-extension/commit/d082b22fcaefed0c287899b8cc25b4b06928560d)), refs [#394](https://github.com/wera-jobs/wera-extension/issues/394)
* **bridge:** pass the dashboard's System theme to the panel ([14a28ec](https://github.com/wera-jobs/wera-extension/commit/14a28ec5015b8b81ec0df5f6084d6249dced48d1)), refs [#399](https://github.com/wera-jobs/wera-extension/issues/399)
* **content:** read Breezy postings from the page ([2e7b8cb](https://github.com/wera-jobs/wera-extension/commit/2e7b8cbae9e3a0ffd57b56fc2d7018d24595cf63)), refs [#422](https://github.com/wera-jobs/wera-extension/issues/422)
* **content:** read Lever postings from the page ([41fa0ef](https://github.com/wera-jobs/wera-extension/commit/41fa0ef67e67e744385ed13affbd581e956e2b82)), refs [#411](https://github.com/wera-jobs/wera-extension/issues/411)
* **content:** skip job lists, read one-click and careers-site companies ([785e220](https://github.com/wera-jobs/wera-extension/commit/785e220865b70e1712fe2d931c09e6ec0fbcc503))
* **content:** tell Teamtailor applications from Greenhouse ([b2e7cf9](https://github.com/wera-jobs/wera-extension/commit/b2e7cf93b42f7e658548b7fb42c0fe9975c55f82)), refs [#421](https://github.com/wera-jobs/wera-extension/issues/421)
* **page:** show the panel on LinkedIn's signed-out job page ([0ddc46d](https://github.com/wera-jobs/wera-extension/commit/0ddc46d8ab77eb44b945fc9886ff0025b56c07e4)), refs [#429](https://github.com/wera-jobs/wera-extension/issues/429)
* **panel:** keep the pay the panel shows when saving a job ([c12c79d](https://github.com/wera-jobs/wera-extension/commit/c12c79d1a6295ebc9d58a8028f4288460b0c5ad2)), refs [#430](https://github.com/wera-jobs/wera-extension/issues/430)
* **panel:** refuse server addresses that name no host ([b8fd854](https://github.com/wera-jobs/wera-extension/commit/b8fd854d7e5fe83a6af2a9838d3ff1007a2a84a3)), refs [#400](https://github.com/wera-jobs/wera-extension/issues/400)
* **panel:** save a page's job once, however many steps ask ([fddd883](https://github.com/wera-jobs/wera-extension/commit/fddd883961c11e79b8d8146cb1bc0b4deaaf1b0f)), refs [#412](https://github.com/wera-jobs/wera-extension/issues/412)
* **panel:** say 'wrong email or password' when sign-in fails ([a8ca2c9](https://github.com/wera-jobs/wera-extension/commit/a8ca2c9889a5d1f8110e64859d6694c7260e9e7f)), refs [#397](https://github.com/wera-jobs/wera-extension/issues/397)
* **panel:** say Wera can't be reached when Save fails at the server ([501afb9](https://github.com/wera-jobs/wera-extension/commit/501afb9831e65f4d133aa13114d9522e352d7744)), refs [#426](https://github.com/wera-jobs/wera-extension/issues/426)
* **panel:** show no job header on a page that holds no job ([5fd5482](https://github.com/wera-jobs/wera-extension/commit/5fd5482d0523826aa8946f401bffc12580a9c5ac)), refs [#401](https://github.com/wera-jobs/wera-extension/issues/401)
* **panel:** step aside while a site's modal dialog is open ([48e5133](https://github.com/wera-jobs/wera-extension/commit/48e5133789699db59066efe88548641a0c24fa36)), refs [#419](https://github.com/wera-jobs/wera-extension/issues/419)
* **panel:** tell a new account to add a resume before Autofill ([597768f](https://github.com/wera-jobs/wera-extension/commit/597768f344c89e2d75cf15fe24afa9ad7f2c0a94)), refs [#395](https://github.com/wera-jobs/wera-extension/issues/395)
* **panel:** use the typed server for Connect, offer reset only with email ([628a277](https://github.com/wera-jobs/wera-extension/commit/628a2777efb961dcd79b13f3db7f82e5a739aefc))
* **panel:** wait for the AI score for minutes, not 36 seconds ([f3a8923](https://github.com/wera-jobs/wera-extension/commit/f3a892362188e21b4d6edda7cf3d94b94b6fd525)), refs [#425](https://github.com/wera-jobs/wera-extension/issues/425)
* swarm Dec 16 extension fixes ([02b7040](https://github.com/wera-jobs/wera-extension/commit/02b70401cf9a441c3fcfda2a0c11ba531d5f9945))

## [0.27.0](https://github.com/wera-jobs/wera-extension/compare/wera-extension-v0.26.4...wera-extension-v0.27.0) (2026-12-16)


### Features

* **panel,perf:** Wave 2 speedups, local intelligence, standalone Insert, and SOTA UI ([f4fd540](https://github.com/wera-jobs/wera-extension/commit/f4fd540c7ce9c8707d83f70fef9923f72047de5f))
* **panel,perf:** Wave 2 speedups, local intelligence, standalone Insert, and SOTA UI ([0bba615](https://github.com/wera-jobs/wera-extension/commit/0bba615ff822f0d5c8e89439117c646e376feb25))


### Bug Fixes

* **autofill:** Wave 1 correctness, synonyms, Workday/Oracle/iCIMS, and modern widgets ([07df20b](https://github.com/wera-jobs/wera-extension/commit/07df20b2001b6337b3da0389dbc1e9fbba281cdd))
* **autofill:** Wave 1 correctness, synonyms, Workday/Oracle/iCIMS, and widgets ([65ac027](https://github.com/wera-jobs/wera-extension/commit/65ac0270a56256d8eb9295c2f0deb69482dc1339))

## [0.26.4](https://github.com/wera-jobs/wera-extension/compare/wera-extension-v0.26.3...wera-extension-v0.26.4) (2026-12-12)


### Bug Fixes

* **deps:** bump the production group with 4 updates ([#344](https://github.com/wera-jobs/wera-extension/issues/344)) ([9b9ea66](https://github.com/wera-jobs/wera-extension/commit/9b9ea663c198e8b88953ce12e60721190914d435))

## [0.26.3](https://github.com/wera-jobs/wera-extension/compare/wera-extension-v0.26.2...wera-extension-v0.26.3) (2026-12-12)


### Bug Fixes

* **autofill:** keep broad site rules off a phone's code, type and extension and an address's second line ([9a32dbb](https://github.com/wera-jobs/wera-extension/commit/9a32dbb29a7c52e953c409cd3890f8766d3b8ca7)), closes [#339](https://github.com/wera-jobs/wera-extension/issues/339)
* **autofill:** let an opt-in box's label decide instead of skipping it ([e73931e](https://github.com/wera-jobs/wera-extension/commit/e73931eca97ddd4d515b0043fa7d8a0637dcf279))
* **autofill:** let an opt-in box's label decide instead of skipping it ([71b7719](https://github.com/wera-jobs/wera-extension/commit/71b77198bea5a7311230a615100ab17f36ae2099))
* **autofill:** read the heading over an upload whose text adds a size limit ([a0ddced](https://github.com/wera-jobs/wera-extension/commit/a0ddced8470ce27c68f6c12ff991b8e18710c1c1)), closes [#338](https://github.com/wera-jobs/wera-extension/issues/338)
* **autofill:** site rules misreading a phone's country code and an address's second line ([c72c17f](https://github.com/wera-jobs/wera-extension/commit/c72c17f8ba73fdd3eb4dea256b2f9752e567b091))

## [0.26.2](https://github.com/wera-jobs/wera-extension/compare/wera-extension-v0.26.1...wera-extension-v0.26.2) (2026-12-11)


### Bug Fixes

* **autofill:** SmartRecruiters shadow-DOM city/entries, custom buttons, how_heard synonyms, and US +1 phone code disambiguation ([#335](https://github.com/wera-jobs/wera-extension/issues/335)) ([e0b4b1b](https://github.com/wera-jobs/wera-extension/commit/e0b4b1b4971c8a5e451b5e23359ddaf478e7dd41))

## [0.26.1](https://github.com/wera-jobs/wera-extension/compare/wera-extension-v0.26.0...wera-extension-v0.26.1) (2026-12-10)


### Bug Fixes

* SmartRecruiters handle/shadow-DOM/slotted options, sponsorship precision, Greenhouse search pickers, and live-test resilience ([#326](https://github.com/wera-jobs/wera-extension/issues/326)-[#331](https://github.com/wera-jobs/wera-extension/issues/331)) ([#332](https://github.com/wera-jobs/wera-extension/issues/332)) ([34439de](https://github.com/wera-jobs/wera-extension/commit/34439dee03059af2ff0e15b032d111ba004ca758))

## [0.26.0](https://github.com/wera-jobs/wera-extension/compare/wera-extension-v0.25.0...wera-extension-v0.26.0) (2026-12-05)


### Features

* compact LinkedIn card instead of the side panel ([c8feb52](https://github.com/wera-jobs/wera-extension/commit/c8feb5236a65d55ff0cbbec8f8b40d011532c75b))
* **content:** skills drawer and Tailor on LinkedIn's inline card, in a shadow root ([8e6e7da](https://github.com/wera-jobs/wera-extension/commit/8e6e7dacc58c53ab7327133e465a65d846298810))
* **page:** leave LinkedIn job browsing to the inline card ([f95bebe](https://github.com/wera-jobs/wera-extension/commit/f95bebe85622b6148da231cb196f6900c566f1b4)), closes [#301](https://github.com/wera-jobs/wera-extension/issues/301)


### Bug Fixes

* **deps:** bump the production group across 1 directory with 2 updates ([c92e5da](https://github.com/wera-jobs/wera-extension/commit/c92e5da88ee51180f25cd409a2af56d088858688))
* **deps:** bump the production group across 1 directory with 2 updates ([422c80b](https://github.com/wera-jobs/wera-extension/commit/422c80bedb56a631ef122df4844d33e997bf7650))

## [0.25.0](https://github.com/wera-jobs/wera-extension/compare/wera-extension-v0.24.1...wera-extension-v0.25.0) (2026-12-05)


### Features

* **content:** read where a page's Apply button leads ([a291ee3](https://github.com/wera-jobs/wera-extension/commit/a291ee31810a6fb1e4dd2967e96926c997db6225))
* **panel:** add any job by hand, from any page ([a378086](https://github.com/wera-jobs/wera-extension/commit/a37808672c12ef6c6d20fcf065972e56ddffe8d9))
* **panel:** add any job by hand, from any page ([dd94f1c](https://github.com/wera-jobs/wera-extension/commit/dd94f1c9d2de0d01ca8e680011b6eceeaddccdb2))

## [0.24.1](https://github.com/wera-jobs/wera-extension/compare/wera-extension-v0.24.0...wera-extension-v0.24.1) (2026-12-05)


### Bug Fixes

* **api:** give up on a server that does not answer, and say so ([67e9e21](https://github.com/wera-jobs/wera-extension/commit/67e9e216ac1b31cbc86a4ba978f15bca08d62766)), closes [#304](https://github.com/wera-jobs/wera-extension/issues/304)
* **autofill:** answer years of experience questions that name the role ([a9e643b](https://github.com/wera-jobs/wera-extension/commit/a9e643b43a62bf9c789a76bb6292ccd2e1251406)), closes [#306](https://github.com/wera-jobs/wera-extension/issues/306)
* **autofill:** find schools in Greenhouse's list under its own names ([062faac](https://github.com/wera-jobs/wera-extension/commit/062faac66860506da24d769264bf8b1aee7116cf)), closes [#307](https://github.com/wera-jobs/wera-extension/issues/307)
* **badges:** one badge per LinkedIn card ([b1997d6](https://github.com/wera-jobs/wera-extension/commit/b1997d68cf77c38a325e269bfa16db0b94fdc57f))
* **errors:** show the server's reason when a PDF cannot be made ([2721d7c](https://github.com/wera-jobs/wera-extension/commit/2721d7ce45cc86ad20fd7f71f79805e960658a22)), closes [#305](https://github.com/wera-jobs/wera-extension/issues/305)
* **linkedin:** the inline card shows the score and keeps Saved ([3e62b1d](https://github.com/wera-jobs/wera-extension/commit/3e62b1d1614446441cc8cc6ecb6f793d96165f2b)), closes [#302](https://github.com/wera-jobs/wera-extension/issues/302)
* **live-test:** do not count react-select's hidden input as a field ([7d8843b](https://github.com/wera-jobs/wera-extension/commit/7d8843b05bd8174e604fbcae651fd422812c11cc)), closes [#308](https://github.com/wera-jobs/wera-extension/issues/308)
* **privacy:** learn nothing from forms with Remember my answers off ([c4ddddc](https://github.com/wera-jobs/wera-extension/commit/c4ddddc418d6f85a2813e6626467b2f9e7c64c5b)), closes [#303](https://github.com/wera-jobs/wera-extension/issues/303)
* **queue:** forget queued tabs when the browser starts again ([3b067f4](https://github.com/wera-jobs/wera-extension/commit/3b067f4780ee7a541abf6f9280f99f681e8888d4)), closes [#310](https://github.com/wera-jobs/wera-extension/issues/310)
* **security:** keep the API key and sign-in state from web pages ([4d45aa7](https://github.com/wera-jobs/wera-extension/commit/4d45aa798ee613017fdc1618cf82fd03a2536c4e)), closes [#309](https://github.com/wera-jobs/wera-extension/issues/309)
* **security:** let content scripts reach session storage through the background ([7272f19](https://github.com/wera-jobs/wera-extension/commit/7272f19b5d187911368597800fb4a2e569da32ce)), closes [#309](https://github.com/wera-jobs/wera-extension/issues/309)
* the Dec 4 review (privacy, timeouts, autofill misses, hardening, queue, e2e) ([64e1140](https://github.com/wera-jobs/wera-extension/commit/64e11409f7f9aa60415a9e3145c29d9f22386a40))

## [0.24.0](https://github.com/wera-jobs/wera-extension/compare/wera-extension-v0.23.1...wera-extension-v0.24.0) (2026-12-03)


### Features

* autofill intelligence, duplicate resume guard, external job clipper, and LinkedIn job view ([#298](https://github.com/wera-jobs/wera-extension/issues/298)) ([de8299b](https://github.com/wera-jobs/wera-extension/commit/de8299b58372f907a50be8a074ab01f587599554))

## [0.23.1](https://github.com/wera-jobs/wera-extension/compare/wera-extension-v0.23.0...wera-extension-v0.23.1) (2026-12-01)


### Bug Fixes

* Chrome Web Store pre-submission fixes ([#281](https://github.com/wera-jobs/wera-extension/issues/281)-[#284](https://github.com/wera-jobs/wera-extension/issues/284)) ([#285](https://github.com/wera-jobs/wera-extension/issues/285)) ([de05dc2](https://github.com/wera-jobs/wera-extension/commit/de05dc2d810641008b10689a0d23fbc797e25122))
* promote Chrome Web Store pre-submission fixes to main ([275809d](https://github.com/wera-jobs/wera-extension/commit/275809d357c5b6d0994b67ee9d7693bd703552d6))

## [0.23.0](https://github.com/wera-jobs/wera-extension/compare/wera-extension-v0.22.0...wera-extension-v0.23.0) (2026-11-28)


### Features

* keyboard-first: step through Needs you, quick insert anywhere, next queued ([8636f8f](https://github.com/wera-jobs/wera-extension/commit/8636f8faad936d32c7b71fb2139c38ca5e567717)), closes [#276](https://github.com/wera-jobs/wera-extension/issues/276)
* **panel:** catch what the site misread from the resume, and fix it in a click ([ed44477](https://github.com/wera-jobs/wera-extension/commit/ed4447790814147b7ea097585dcb7ce29fc8ca7b)), closes [#272](https://github.com/wera-jobs/wera-extension/issues/272)
* **panel:** dealbreakers at the top, before any filling ([58c3538](https://github.com/wera-jobs/wera-extension/commit/58c35387ec6e1513e222f3334ae9cdbe03f5b107)), closes [#273](https://github.com/wera-jobs/wera-extension/issues/273)
* **panel:** undo autofill, where each value came from, and never fill here ([b54a3e5](https://github.com/wera-jobs/wera-extension/commit/b54a3e5ee1500b37c6b4d1a7bdab7062ad5d8977)), closes [#271](https://github.com/wera-jobs/wera-extension/issues/271)
* **panel:** what tailoring changed, and the pages before they're attached ([5da260e](https://github.com/wera-jobs/wera-extension/commit/5da260e9784d9a11ff4c1d92abdcbed355271839)), closes [#275](https://github.com/wera-jobs/wera-extension/issues/275)
* warn before applying again to a repost, or soon after at the same company ([fb72b74](https://github.com/wera-jobs/wera-extension/commit/fb72b7432cb6912a5988d8576922c67e217367e2)), closes [#274](https://github.com/wera-jobs/wera-extension/issues/274)


### Bug Fixes

* **autofill:** read a list's choices in line with this frame's fills ([5aab8c2](https://github.com/wera-jobs/wera-extension/commit/5aab8c2ea8ad9403dc4618883fb97436b2808f7b)), closes [#268](https://github.com/wera-jobs/wera-extension/issues/268)
* clearing the profile cache never throws ([e241d6b](https://github.com/wera-jobs/wera-extension/commit/e241d6b0ea2e3b7e84b147e5653be1685a25fa00)), closes [#266](https://github.com/wera-jobs/wera-extension/issues/266)
* **details:** edits and forgotten answers reach the very next Autofill ([a055a8c](https://github.com/wera-jobs/wera-extension/commit/a055a8ca85fba656392324d42bad119f4f153d34)), closes [#269](https://github.com/wera-jobs/wera-extension/issues/269)
* **firefox:** session storage, the last tab, and a frame's site ([ed25cbf](https://github.com/wera-jobs/wera-extension/commit/ed25cbf6849ef825c6dd822ef7120b1d8f42c59f)), closes [#266](https://github.com/wera-jobs/wera-extension/issues/266)
* **queue:** fill in background tabs, one change at a time, and hear every submit ([e6e4c31](https://github.com/wera-jobs/wera-extension/commit/e6e4c3121b54fa94d67e5440bde4e4ae2b45d994))
* **queue:** pick up items lined up any other way, without a write loop ([15e57c6](https://github.com/wera-jobs/wera-extension/commit/15e57c65fdb9fe4c5af2f481e5710dbfffe0cd49)), closes [#270](https://github.com/wera-jobs/wera-extension/issues/270)
* **rules:** safe patterns, switches that never stick, and the badges switch ([acb85f0](https://github.com/wera-jobs/wera-extension/commit/acb85f00fe338f958d8f40d72ef3bc2bd3a71369)), closes [#267](https://github.com/wera-jobs/wera-extension/issues/267)
* **vault:** a password per job site, sent only to that site's account form ([0effca9](https://github.com/wera-jobs/wera-extension/commit/0effca99b0fcf3825a4c05651d3a88777fe4de23)), closes [#265](https://github.com/wera-jobs/wera-extension/issues/265)

## [0.22.0](https://github.com/wera-jobs/wera-extension/compare/wera-extension-v0.21.0...wera-extension-v0.22.0) (2026-11-28)


### Features

* a live test for every night, on fresh postings ([9d9979a](https://github.com/wera-jobs/wera-extension/commit/9d9979a9570616e4a7852dabd0dbbc7adb458901)), closes [#139](https://github.com/wera-jobs/wera-extension/issues/139)
* an application queue the person reviews and submits ([e41bede](https://github.com/wera-jobs/wera-extension/commit/e41bede1a039e310cedaf86cf231c9ddaa434b74)), closes [#150](https://github.com/wera-jobs/wera-extension/issues/150)
* **autofill:** answer yes/no questions the user's data settles ([e0855c1](https://github.com/wera-jobs/wera-extension/commit/e0855c1a30f7a696c86e49399b3bcc49ce89b3f0)), closes [#234](https://github.com/wera-jobs/wera-extension/issues/234)
* **autofill:** enter inferred ticks on a checklist, marked to check ([38c7025](https://github.com/wera-jobs/wera-extension/commit/38c7025d23269fc29959e03e08a9077bf128e946)), closes [#233](https://github.com/wera-jobs/wera-extension/issues/233)
* **autofill:** read and fill rich-text editors, ARIA checkboxes, choice rows and closed roots ([7d5e6f5](https://github.com/wera-jobs/wera-extension/commit/7d5e6f51370f6724a9774ffc56773d27a2abd43e)), closes [#245](https://github.com/wera-jobs/wera-extension/issues/245)
* **boards:** job-board cards show the tracker's status, sponsorship and early, and save in a click ([9d732b5](https://github.com/wera-jobs/wera-extension/commit/9d732b5027f3abc48f8f18573512111f234c70e1)), closes [#252](https://github.com/wera-jobs/wera-extension/issues/252)
* earlier answers first in the Wera button, and in My details ([a833702](https://github.com/wera-jobs/wera-extension/commit/a83370270ccf454777fc26f0439974cc139d9b5b)), closes [#254](https://github.com/wera-jobs/wera-extension/issues/254)
* Firefox build, and an Edge note ([0810c3c](https://github.com/wera-jobs/wera-extension/commit/0810c3ca55ee73a3653f4e2b2b99598b8f7130fb)), closes [#153](https://github.com/wera-jobs/wera-extension/issues/153)
* **panel:** a written letter goes straight into the form, to read, copy, edit or rewrite ([1628363](https://github.com/wera-jobs/wera-extension/commit/1628363a100632fb38daa353fb6323b13d864033)), closes [#249](https://github.com/wera-jobs/wera-extension/issues/249)
* **panel:** add a missing skill, change status, follow the company, see early and the fit's parts ([3ef89c9](https://github.com/wera-jobs/wera-extension/commit/3ef89c9f0eea20f7e2fc03206505247fb9e838e5)), closes [#251](https://github.com/wera-jobs/wera-extension/issues/251)
* **panel:** completion card, details editing, feedback and practice, as Jobright does ([6cedcf1](https://github.com/wera-jobs/wera-extension/commit/6cedcf11cf7caa6250cdb31c6c8359e88537caa0)), closes [#238](https://github.com/wera-jobs/wera-extension/issues/238)
* **panel:** referrals start clean on each job, and log contacts there ([3af782a](https://github.com/wera-jobs/wera-extension/commit/3af782ad79ce608afeb9c04f3e8fd42c65c77df4)), closes [#253](https://github.com/wera-jobs/wera-extension/issues/253)
* report how autofill fared on each page, purposes only ([6375e65](https://github.com/wera-jobs/wera-extension/commit/6375e65be007299f7120fc5af4de7f2328c3aea5)), closes [#133](https://github.com/wera-jobs/wera-extension/issues/133)
* say when a question asks about what the resume lacks ([d3fa13c](https://github.com/wera-jobs/wera-extension/commit/d3fa13c28dfa4a97b96cdd081321ea61e68e2402))
* several base resumes, the picked one sticks and tailoring starts from it ([e9ae284](https://github.com/wera-jobs/wera-extension/commit/e9ae2841b2a930d9855bd545bd4533de8a669b6e)), closes [#248](https://github.com/wera-jobs/wera-extension/issues/248)
* site rules as data, fixed for every install within an hour ([f62f346](https://github.com/wera-jobs/wera-extension/commit/f62f346a5aad155ee2f72ecb61c1b5b9b8d9d5c5)), closes [#143](https://github.com/wera-jobs/wera-extension/issues/143)
* **sites:** ten more systems, and cookie banners and data consents read right ([0718402](https://github.com/wera-jobs/wera-extension/commit/07184027b6c4580f9c673c276f8c95811a747b8f)), closes [#239](https://github.com/wera-jobs/wera-extension/issues/239)
* the dashboard can line jobs up in the application queue ([7795e3f](https://github.com/wera-jobs/wera-extension/commit/7795e3face96c32952c83d9b979aa7058023d015)), closes [#150](https://github.com/wera-jobs/wera-extension/issues/150)
* **workday:** create and sign in to job-site accounts with a password kept in the browser ([856c99d](https://github.com/wera-jobs/wera-extension/commit/856c99dc74678122298cb51b63eabe03bd8e6260)), closes [#141](https://github.com/wera-jobs/wera-extension/issues/141)


### Bug Fixes

* **autofill:** add job and school blocks once per form ([e8b7716](https://github.com/wera-jobs/wera-extension/commit/e8b7716ea8a45a98f0e33ce2b5002c8b7ab7421c)), closes [#231](https://github.com/wera-jobs/wera-extension/issues/231)
* **autofill:** fill one batch at a time per frame, and make Stop final ([74b94f4](https://github.com/wera-jobs/wera-extension/commit/74b94f4220f4f64437b4a5770079c2a0e465fef7)), closes [#241](https://github.com/wera-jobs/wera-extension/issues/241)
* **autofill:** find schools in lists that search a server, or choose Other ([58f426b](https://github.com/wera-jobs/wera-extension/commit/58f426b6e75647088d5587b9d0d65b021e83e238)), closes [#237](https://github.com/wera-jobs/wera-extension/issues/237)
* **autofill:** keep a dropdown's first pick, and scroll long lists for it ([28b8184](https://github.com/wera-jobs/wera-extension/commit/28b81848c03078f79e14cc813786e82aff7b0923)), closes [#243](https://github.com/wera-jobs/wera-extension/issues/243)
* **autofill:** keep the applicant's details out of job, school and reference blocks ([53af0fa](https://github.com/wera-jobs/wera-extension/commit/53af0fae6fcffcd121d389045498e6faa7f0a6b7)), closes [#244](https://github.com/wera-jobs/wera-extension/issues/244)
* **autofill:** never call a non-veteran a veteran; three veteran states ([0c7145a](https://github.com/wera-jobs/wera-extension/commit/0c7145a0b26c4eaefe922cc20b7e8541d85d9247)), closes [#229](https://github.com/wera-jobs/wera-extension/issues/229)
* **autofill:** never-worked-here and military status, from the live test ([11eaabb](https://github.com/wera-jobs/wera-extension/commit/11eaabbfa2d347f1ca3f486663bcbad365562ab2)), closes [#139](https://github.com/wera-jobs/wera-extension/issues/139)
* **autofill:** one country code per phone number ([2ba01ed](https://github.com/wera-jobs/wera-extension/commit/2ba01edf927ce147482f985c6486e8347c3e2176)), closes [#230](https://github.com/wera-jobs/wera-extension/issues/230)
* **autofill:** wait for an upload to end before judging it ([fcbc506](https://github.com/wera-jobs/wera-extension/commit/fcbc5062d41a96d79edc0a70701fee231c39fb72)), closes [#246](https://github.com/wera-jobs/wera-extension/issues/246)
* dashboard edits reach the next Autofill, and self-hosted connect works ([e1ec4cf](https://github.com/wera-jobs/wera-extension/commit/e1ec4cf4c0bc736515e7ae3860b39ce589ae46fd)), closes [#250](https://github.com/wera-jobs/wera-extension/issues/250)
* lighter on sites that are not job sites, and tidy for the store ([a88792b](https://github.com/wera-jobs/wera-extension/commit/a88792bd9c2af06b76fc5495799a6595d1cfaa1f)), closes [#247](https://github.com/wera-jobs/wera-extension/issues/247)
* **panel:** the × hides Wera at once, and only the user brings it back ([035535c](https://github.com/wera-jobs/wera-extension/commit/035535ca15d8dc135999970d2d07a7733ab60657)), closes [#232](https://github.com/wera-jobs/wera-extension/issues/232)
* the panel shows again on pages with icons ([3264564](https://github.com/wera-jobs/wera-extension/commit/3264564f60ea8d9c2ed2ae3ff94f5d39abeda169)), closes [#245](https://github.com/wera-jobs/wera-extension/issues/245)
* **tracking:** mark Applied on single-page and embedded forms, never on a refused submit ([4671298](https://github.com/wera-jobs/wera-extension/commit/467129818fbaa3c477f81afdb93a777775fd8f37)), closes [#242](https://github.com/wera-jobs/wera-extension/issues/242)


### Performance

* **autofill:** start the AI at once, and load what a fill needs before the press ([fd5de25](https://github.com/wera-jobs/wera-extension/commit/fd5de25ad4d56705beb45e5ef5c3a4f2e302f26d)), closes [#235](https://github.com/wera-jobs/wera-extension/issues/235)
* **panel:** keep the resume and letter files instead of fetching them per press ([332ab25](https://github.com/wera-jobs/wera-extension/commit/332ab25364d12a85261e1dc3c5ceb17c02f2ddc6)), closes [#236](https://github.com/wera-jobs/wera-extension/issues/236)


### Documentation

* Chrome Web Store listing kit ([f5a826f](https://github.com/wera-jobs/wera-extension/commit/f5a826f7d765ff1b5d51595be35051c52b1f9c53))

## [0.21.0](https://github.com/wera-jobs/wera-extension/compare/wera-extension-v0.20.1...wera-extension-v0.21.0) (2026-11-23)


### Features

* **autofill:** learn from user corrections to filled fields ([5bb351b](https://github.com/wera-jobs/wera-extension/commit/5bb351b459b424d5ca12e45a9795c6046585ff3f))
* **autofill:** learn from user corrections to filled fields ([1cca3d2](https://github.com/wera-jobs/wera-extension/commit/1cca3d27a96dde90499bdab62e3b2b2e7131e7b0)), closes [#144](https://github.com/wera-jobs/wera-extension/issues/144)
* **autofill:** stay open through pre-form consent, location, and account steps ([9364b45](https://github.com/wera-jobs/wera-extension/commit/9364b45f8f96bd88e2d777d53ca1b94d6a07f140))
* **autofill:** stay open through pre-form consent, location, and account steps ([9e1c0f3](https://github.com/wera-jobs/wera-extension/commit/9e1c0f3c030c7a50bb130233599ace4fca8531a6)), closes [#136](https://github.com/wera-jobs/wera-extension/issues/136)
* **boards:** show Wera fit badges on LinkedIn, Indeed, and Glassdoor search lists ([a97707f](https://github.com/wera-jobs/wera-extension/commit/a97707f92640ad4d66753f29043f6ee942971425))
* **boards:** show Wera fit badges on LinkedIn, Indeed, and Glassdoor search lists ([ddcd376](https://github.com/wera-jobs/wera-extension/commit/ddcd37603ed285010b6a2b1a6c0540aa86524e93)), closes [#146](https://github.com/wera-jobs/wera-extension/issues/146)
* **classify:** recognize German, French, Spanish, and Dutch application forms ([3784b4d](https://github.com/wera-jobs/wera-extension/commit/3784b4d0aeb759258d2f20cfccf3d0686e687547))
* **classify:** recognize German, French, Spanish, and Dutch application forms ([8b2e998](https://github.com/wera-jobs/wera-extension/commit/8b2e998f1e3ad3acd9efd8fafcbea27220d771de)), closes [#152](https://github.com/wera-jobs/wera-extension/issues/152)
* **extension:** 13 ATS site rules, search-list fit badges, and resume picker ([4978341](https://github.com/wera-jobs/wera-extension/commit/4978341fa4564af098b24743478996e9ca46b9dd))
* **extension:** pre-form gates, correction learning, submit tracking, lighter page detector, and EU languages ([a7a236b](https://github.com/wera-jobs/wera-extension/commit/a7a236b621cf049c6cf2436eea205165566f4ee6))
* **panel:** choose which resume to attach on an application ([f2576a9](https://github.com/wera-jobs/wera-extension/commit/f2576a9070021d5cfa737f859f1695e1530e9514))
* **panel:** choose which resume to attach on an application ([9b87c78](https://github.com/wera-jobs/wera-extension/commit/9b87c78db41e4b09b0ea7a140a2a906bf3291e1e)), closes [#147](https://github.com/wera-jobs/wera-extension/issues/147)
* **sites:** add site rules for 13 additional applicant systems ([705efc2](https://github.com/wera-jobs/wera-extension/commit/705efc2f77d118e1881e4605a19827619fc97def))
* **sites:** add site rules for 13 additional applicant systems ([a29d3d2](https://github.com/wera-jobs/wera-extension/commit/a29d3d2c0aad681de1b6616e588aae79122ada34)), closes [#142](https://github.com/wera-jobs/wera-extension/issues/142)
* **watch:** detect submissions from ATS submit requests ([c3fafe6](https://github.com/wera-jobs/wera-extension/commit/c3fafe6e25173fa2ba20c7c095212c51b8ad1c4a))
* **watch:** detect submissions from ATS submit requests ([3cbf76e](https://github.com/wera-jobs/wera-extension/commit/3cbf76e601dda7b8438e0c074c4c8b96ed747297)), closes [#145](https://github.com/wera-jobs/wera-extension/issues/145)


### Performance

* **page:** split lightweight detector from form engine ([508b188](https://github.com/wera-jobs/wera-extension/commit/508b18879d06d72fedc246aba80d40a9e06985d1))
* **page:** split lightweight detector from form engine ([3511ea8](https://github.com/wera-jobs/wera-extension/commit/3511ea809f517a101f3a173716038d4bb178f6f2)), closes [#148](https://github.com/wera-jobs/wera-extension/issues/148)

## [0.20.1](https://github.com/wera-jobs/wera-extension/compare/wera-extension-v0.20.0...wera-extension-v0.20.1) (2026-11-23)


### Bug Fixes

* **panel:** keep the site's Apply button clear of the panel on custom career sites ([2f795f9](https://github.com/wera-jobs/wera-extension/commit/2f795f9d45b59c4c01c0916709c6c4d3279b246b)), closes [#135](https://github.com/wera-jobs/wera-extension/issues/135)

## [0.20.0](https://github.com/wera-jobs/wera-extension/compare/wera-extension-v0.19.3...wera-extension-v0.20.0) (2026-11-22)


### Features

* **assist:** add inline quick-fill picker for individual application fields ([bb1f55e](https://github.com/wera-jobs/wera-extension/commit/bb1f55e2ce4977d853fcf37620b5104a1768f844))
* **sites:** add LinkedIn Easy Apply and Indeed Apply site adapters ([7b82c59](https://github.com/wera-jobs/wera-extension/commit/7b82c591dcaa704bfe27bd34a69a2f3e63981927))


### Bug Fixes

* **autofill:** handle embedded React-Select v5 portals and async controlled inputs ([0e85ea1](https://github.com/wera-jobs/wera-extension/commit/0e85ea112844fd89fe864afbe9fdba396aa0105d))

## [0.19.3](https://github.com/wera-jobs/wera-extension/compare/wera-extension-v0.19.2...wera-extension-v0.19.3) (2026-11-22)


### Bug Fixes

* **assist:** invalidate SPA job context and avoid DOM mutation on focus ([edc69ac](https://github.com/wera-jobs/wera-extension/commit/edc69ac6e465821eed31e4d3243cdc7c0382da4f))
* **autofill:** clear watchUser on blur and verify file uploads before marking filled ([1ffa976](https://github.com/wera-jobs/wera-extension/commit/1ffa9767eb7e89ac689923c5e8f274422e49fc24))
* **background:** preserve job context across cross-origin Apply redirects and clear profileCache after learning ([9b4be2b](https://github.com/wera-jobs/wera-extension/commit/9b4be2b6d7e026a3dfb0367cbef0f9c0b26b691a))
* **match:** handle parenthetical acronyms in proper names and between-range values ([a302b1d](https://github.com/wera-jobs/wera-extension/commit/a302b1d06ecaf4e02ca6acb40f5806c8fecf9ac0))

## [0.19.2](https://github.com/wera-jobs/wera-extension/compare/wera-extension-v0.19.1...wera-extension-v0.19.2) (2026-11-22)


### Bug Fixes

* **autofill:** verify combobox widgets keep their selected option ([38da73b](https://github.com/wera-jobs/wera-extension/commit/38da73b19215636456f0100e9277ba31cc8f030d))
* **autofill:** wait for slow ATS add-blocks to render before scanning ([c346f68](https://github.com/wera-jobs/wera-extension/commit/c346f6892c4c94147b8aad7f9affd4dba793e058))
* **panel:** display Wera's stored company logo before scraping the page ([e19ac01](https://github.com/wera-jobs/wera-extension/commit/e19ac0144c496a140d24c221ecd37a63c74fdbef))
* **workday:** continue autofilling across multi-page steps and spinners ([26bab9f](https://github.com/wera-jobs/wera-extension/commit/26bab9f1b5c327919636970bbc3763acecda7a84))
* **workday:** fill start and end dates inside fieldsets and spinbuttons ([81204da](https://github.com/wera-jobs/wera-extension/commit/81204dafde857a234427742a35295ed4f8e3da39))

## [0.19.1](https://github.com/wera-jobs/wera-extension/compare/wera-extension-v0.19.0...wera-extension-v0.19.1) (2026-11-22)


### Bug Fixes

* **deps:** bump lucide-react ([3792285](https://github.com/wera-jobs/wera-extension/commit/37922857741b9115cb7ccad1f53b42752da09ed8))
* **deps:** bump lucide-react from 1.70.0 to 1.75.0 in the production group across 1 directory ([d990b3b](https://github.com/wera-jobs/wera-extension/commit/d990b3ba45620effe5978fdb1d2b1194896daa14))
* **hydration:** avoid DOM mutations during passive form detection ([aa12e63](https://github.com/wera-jobs/wera-extension/commit/aa12e63c94218d2dbbaace22c134ca265a40c810)), closes [#179](https://github.com/wera-jobs/wera-extension/issues/179)
* **panel:** keep autofill reachable after Apply and improve form detection ([92f00a8](https://github.com/wera-jobs/wera-extension/commit/92f00a83521b380c364b8dfc8050e98d58786db9))


### Performance

* **autofill:** cache applicant details and saved answers in session storage ([5182035](https://github.com/wera-jobs/wera-extension/commit/51820359d607641ecc2b42d3d72eb30b45fbe377)), closes [#149](https://github.com/wera-jobs/wera-extension/issues/149)


### Documentation

* **readme:** make README more concise and scannable ([96c7b80](https://github.com/wera-jobs/wera-extension/commit/96c7b80b1ec48c88b38bebd472d17f45b4be0054))

## [0.19.0](https://github.com/wera-jobs/wera-extension/compare/wera-extension-v0.18.0...wera-extension-v0.19.0) (2026-11-19)


### Features

* **panel:** My details, every application detail one tap from the clipboard ([8c734d3](https://github.com/wera-jobs/wera-extension/commit/8c734d32fdf64dae8f3180ca37295f41571be140)), closes [#140](https://github.com/wera-jobs/wera-extension/issues/140)
* **sign-in:** connect from the Wera dashboard, without typing a password here ([af64a62](https://github.com/wera-jobs/wera-extension/commit/af64a6215a0b8b00ca7614449314b75230db1a42)), closes [#137](https://github.com/wera-jobs/wera-extension/issues/137)


### Bug Fixes

* **sign-in:** keep the Wera address with both ways in, and update the end-to-end sign-in ([f87add4](https://github.com/wera-jobs/wera-extension/commit/f87add45c0473361dba64a1fea4273e73b0a9d64)), closes [#137](https://github.com/wera-jobs/wera-extension/issues/137)

## [0.18.0](https://github.com/wera-jobs/wera-extension/compare/wera-extension-v0.17.1...wera-extension-v0.18.0) (2026-11-19)


### Features

* **autofill:** tell Wera which resume and letter went with an application ([6156c5f](https://github.com/wera-jobs/wera-extension/commit/6156c5f0689fdc314bfcd0ffbe653f74f77b312f))

## [0.17.1](https://github.com/wera-jobs/wera-extension/compare/wera-extension-v0.17.0...wera-extension-v0.17.1) (2026-11-19)


### Bug Fixes

* **assist:** keep the AI's request out of the form, and show it beside the draft ([5b9c419](https://github.com/wera-jobs/wera-extension/commit/5b9c4192057820220ca737c861d0acd0cea9461d)), closes [#159](https://github.com/wera-jobs/wera-extension/issues/159)
* **autofill:** know work-permit and immigration-case questions ([390a3ff](https://github.com/wera-jobs/wera-extension/commit/390a3ff34062ca266571fa836eef9f451c2ab384)), closes [#156](https://github.com/wera-jobs/wera-extension/issues/156)
* **autofill:** leave how the person says their name to them ([ddbf5cd](https://github.com/wera-jobs/wera-extension/commit/ddbf5cd318fe2c03603b8d01b70aa87810c2b151)), closes [#163](https://github.com/wera-jobs/wera-extension/issues/163)
* **autofill:** leave work rights in another country to the person ([8cca22c](https://github.com/wera-jobs/wera-extension/commit/8cca22c20cb9c453938fd988e23191e3c87761be)), closes [#156](https://github.com/wera-jobs/wera-extension/issues/156)
* **autofill:** never narrow self-identification to a sub-group ([246824a](https://github.com/wera-jobs/wera-extension/commit/246824a6b3075c3bfaffa2991d49af623a71d26e)), closes [#158](https://github.com/wera-jobs/wera-extension/issues/158)
* **autofill:** offer the salary expectation, never enter it by itself ([ad3d07c](https://github.com/wera-jobs/wera-extension/commit/ad3d07c579394a10f3cda1e1b1ff212f56fd9f52)), closes [#160](https://github.com/wera-jobs/wera-extension/issues/160)
* **autofill:** take a school, subject or employer only by its own name ([ebf795c](https://github.com/wera-jobs/wera-extension/commit/ebf795c2b64ba9b7ef8a30934ba8a7c63064e91d)), closes [#157](https://github.com/wera-jobs/wera-extension/issues/157)
* **panel:** list work-rights questions for another country even when optional ([89b1f2c](https://github.com/wera-jobs/wera-extension/commit/89b1f2cc6a74142bb9675dd05e477c4c88c4355c)), closes [#156](https://github.com/wera-jobs/wera-extension/issues/156)
* **panel:** say when Apply with Wera opened no application ([e43a0f6](https://github.com/wera-jobs/wera-extension/commit/e43a0f693eb1a6be8965f2b5eebd242fa0ac88e8)), closes [#161](https://github.com/wera-jobs/wera-extension/issues/161)


### Documentation

* **readme:** describe the corner note, salary offers, exact names and Report a problem ([0f49112](https://github.com/wera-jobs/wera-extension/commit/0f4911288f73973ef30a16f563de16ac9bd5a2d1)), closes [#163](https://github.com/wera-jobs/wera-extension/issues/163)

## [0.17.0](https://github.com/wera-jobs/wera-extension/compare/wera-extension-v0.16.2...wera-extension-v0.17.0) (2026-11-19)


### Features

* **panel:** report a problem to the Wera team ([45de209](https://github.com/wera-jobs/wera-extension/commit/45de209b17380bb0d3219310e39d7d035268e78d))


### Bug Fixes

* **panel:** say "Job applied" in a corner, and keep the tab unless asked ([757dae8](https://github.com/wera-jobs/wera-extension/commit/757dae82e68880b56e5a220c59d2194139a0c1d0))

## [0.16.2](https://github.com/wera-jobs/wera-extension/compare/wera-extension-v0.16.1...wera-extension-v0.16.2) (2026-11-18)


### Bug Fixes

* **assist:** show the draft button on a box focused a moment before ([1b757ee](https://github.com/wera-jobs/wera-extension/commit/1b757eeb55614ac9077df3181c1d71c34399dd49))
* **panel:** never show the signed-in person's photo as the company logo ([b7d0365](https://github.com/wera-jobs/wera-extension/commit/b7d03655d70f5eabd6c385d59fef5050ac93760f))

## [0.16.1](https://github.com/wera-jobs/wera-extension/compare/wera-extension-v0.16.0...wera-extension-v0.16.1) (2026-11-15)


### Bug Fixes

* **panel:** add the panel only once a server-rendered page has started ([3d4a3cc](https://github.com/wera-jobs/wera-extension/commit/3d4a3cc0210052bbb5961211643c462917a43c67))
* **panel:** draw the logo in the brand's colors, and match the dashboard's palette ([4bdc859](https://github.com/wera-jobs/wera-extension/commit/4bdc8592b523f3eae5661dfa1697ff23a5f1eb6b))
* **panel:** drop the company name from a page's title ([1efaba0](https://github.com/wera-jobs/wera-extension/commit/1efaba040eae26a918934ffbe97c9d3bc9cccf5d))
* **panel:** fade the docked panel in instead of sliding it ([6b78b42](https://github.com/wera-jobs/wera-extension/commit/6b78b425b10ef76b194162b4898d8278200ab787))

## [0.16.0](https://github.com/wera-jobs/wera-extension/compare/wera-extension-v0.15.2...wera-extension-v0.16.0) (2026-11-14)


### Features

* **autofill:** enter inferred list choices marked to check, and answer guesses in one click ([6d4d301](https://github.com/wera-jobs/wera-extension/commit/6d4d3019d33afc3683c7b5b36a027307c9c80f17))
* **autofill:** stop a fill in progress ([c3f6820](https://github.com/wera-jobs/wera-extension/commit/c3f68201f11394f955c51a0a76af294008670923))
* **panel:** draw the header logo at the dashboard's size and make collapse clearer ([6d777f9](https://github.com/wera-jobs/wera-extension/commit/6d777f95a2a0f495a0f4cd903443649a588eded5))
* **panel:** draw the launcher as a tab in Wera's color with a clear close button ([5174d40](https://github.com/wera-jobs/wera-extension/commit/5174d40eaac2cb64edb8d664b703d6323cd25d8d))
* **panel:** find the company's logo on its own site ([7e233dc](https://github.com/wera-jobs/wera-extension/commit/7e233dc003cc2f86025d14c902b7db7757ffcb9c))
* **panel:** say why a job has no fit score when the user's rules rule it out ([f92226b](https://github.com/wera-jobs/wera-extension/commit/f92226b9e3d0cab507f2b78c226857ebfb040dd3))
* **panel:** show keyword match as a bar and get the fit score from an application ([347746b](https://github.com/wera-jobs/wera-extension/commit/347746b7ae55c03af2529f9cb9582f4c5dbbe32a))
* **panel:** show the job and its pay before sign-in ([9797e6d](https://github.com/wera-jobs/wera-extension/commit/9797e6de44f897166ef71eb228bfff612e8a6537))


### Documentation

* **readme:** describe the launcher tab, stop, list choices and the fit score button ([58db415](https://github.com/wera-jobs/wera-extension/commit/58db41580d168befaf756c1762c852dd91de4d2a))

## [0.15.2](https://github.com/wera-jobs/wera-extension/compare/wera-extension-v0.15.1...wera-extension-v0.15.2) (2026-11-11)


### Bug Fixes

* **deps:** bump lucide-react to 1.70.0 and dev tooling ([8436c69](https://github.com/wera-jobs/wera-extension/commit/8436c699b3942ced5382360026f3846996b30c7f))
* **deps:** dependency updates from Dependabot ([cd8dccf](https://github.com/wera-jobs/wera-extension/commit/cd8dccf660cdac40bf2fcf443a8aff83b2e84db8))

## [0.15.1](https://github.com/wera-jobs/wera-extension/compare/wera-extension-v0.15.0...wera-extension-v0.15.1) (2026-11-11)


### Bug Fixes

* **deps:** bump lucide-react ([e2b0a92](https://github.com/wera-jobs/wera-extension/commit/e2b0a926487b36e7fe7e81b64391a03ab06274b9))
* **deps:** dependency updates from Dependabot ([534d87e](https://github.com/wera-jobs/wera-extension/commit/534d87e9871296fa76af9f5c69c51a8ccd4924f7))

## [0.15.0](https://github.com/wera-jobs/wera-extension/compare/wera-extension-v0.14.1...wera-extension-v0.15.0) (2026-11-11)


### Features

* **panel:** a simpler sign-in ([0d1d4aa](https://github.com/wera-jobs/wera-extension/commit/0d1d4aa39ba655483588a5b4d7908ac9f1ae566a))
* **panel:** dock beside the page and open with the job ([53a99ae](https://github.com/wera-jobs/wera-extension/commit/53a99ae9c27edab2da757e3283ef3e765b662ae5))
* **panel:** hide the Wera tab until the next visit, on a site, or everywhere ([3fc5431](https://github.com/wera-jobs/wera-extension/commit/3fc5431a3b144bd7d0d21115e4f9defc784ae757))
* **panel:** settings as grouped switches, with the account on top ([c5559da](https://github.com/wera-jobs/wera-extension/commit/c5559da838365633a2696d36466dbecb4db0627d))


### Bug Fixes

* **panel:** keep room for the panel when the site replaces &lt;html&gt; ([31f65bb](https://github.com/wera-jobs/wera-extension/commit/31f65bbb8ff1f1527ac9c5798c22aa01421680fc))


### Refactoring

* **panel:** drop the old job card and facts line ([b971272](https://github.com/wera-jobs/wera-extension/commit/b97127239cdca8a2aa654cf1cf32fbe7d6599ceb))

## [0.14.1](https://github.com/wera-jobs/wera-extension/compare/wera-extension-v0.14.0...wera-extension-v0.14.1) (2026-11-11)


### Bug Fixes

* **fill:** read a multi-select's chips as its answer ([fc1123f](https://github.com/wera-jobs/wera-extension/commit/fc1123fa42a79b3f538a84c056e3bb84bb2fc086))
* **fill:** wait for the user and give their field back ([a3b5ee3](https://github.com/wera-jobs/wera-extension/commit/a3b5ee31ce797b8bce0ce6fc97ce34a6e38674c3))
* **learn:** remember only answers that mean something on the next form ([6cbf1fb](https://github.com/wera-jobs/wera-extension/commit/6cbf1fbc0f8b5c43722b8314fda614d95290739e))
* **panel:** keep Apply with Wera on screen while the page is re-read ([c57276c](https://github.com/wera-jobs/wera-extension/commit/c57276c8e9eb49dba396abcdf96949a084c66c92))
* **panel:** never cover the site, and stay open from posting to application ([25286ff](https://github.com/wera-jobs/wera-extension/commit/25286ffdf3e0d0fdf3e701924a8f1d6741eeff03))
* **watch:** no "Job applied" from a form nobody opened ([8ea1f96](https://github.com/wera-jobs/wera-extension/commit/8ea1f96abce76acde95f0cbbb4107b370a615efd))

## [0.14.0](https://github.com/wera-jobs/wera-extension/compare/wera-extension-v0.13.0...wera-extension-v0.14.0) (2026-11-04)


### Features

* **panel:** find someone to refer you ([4d79e33](https://github.com/wera-jobs/wera-extension/commit/4d79e33bff02b0c1625a20dac5b84b003effe316))
* **panel:** show a job's pay and age, and say when it may be too late ([00dba50](https://github.com/wera-jobs/wera-extension/commit/00dba506624511d40d1c18bf0ee90f06aeacacb6))


### Documentation

* describe the pay and age line and the referral helper ([eb435c0](https://github.com/wera-jobs/wera-extension/commit/eb435c0e06288586030bd827c49281469cfb6075))

## [0.13.0](https://github.com/wera-jobs/wera-extension/compare/wera-extension-v0.12.1...wera-extension-v0.13.0) (2026-11-04)


### Features

* **panel:** move the Wera tab up or down the page ([ff103cc](https://github.com/wera-jobs/wera-extension/commit/ff103ccfd03215c5e1e9f19b377ab4fbb7ded55a))
* **panel:** say Job applied, then leave the page ([df8dd21](https://github.com/wera-jobs/wera-extension/commit/df8dd2173a11c0136b563500d3744b6a4f5f3241))
* **panel:** show a job's keyword match before it is saved ([197879b](https://github.com/wera-jobs/wera-extension/commit/197879baa2da42a81b234f98d1cd5f25f92d15d5))
* **panel:** show the fit score a tailored resume earns ([067733e](https://github.com/wera-jobs/wera-extension/commit/067733e451bb56d9a58423592d9056d61c04cef1))


### Bug Fixes

* **detect:** tell job lists, student aid and site search from jobs ([cc550d8](https://github.com/wera-jobs/wera-extension/commit/cc550d895349d388e57e181090ad09f27f1bbeeb))

## [0.12.1](https://github.com/wera-jobs/wera-extension/compare/wera-extension-v0.12.0...wera-extension-v0.12.1) (2026-11-04)


### Bug Fixes

* **panel:** keep the panel its own size on any site ([8dc5600](https://github.com/wera-jobs/wera-extension/commit/8dc56006bb974e0f38efd6879f9d61ebbec3bc6e))

## [0.12.0](https://github.com/wera-jobs/wera-extension/compare/wera-extension-v0.11.0...wera-extension-v0.12.0) (2026-11-03)


### Features

* **panel:** sign in at wera-jobs.com by default ([2e23c8b](https://github.com/wera-jobs/wera-extension/commit/2e23c8b7688a44671d1ec18a6320f9ea88524062))
* **theme:** start in light mode like the dashboard ([46a4e00](https://github.com/wera-jobs/wera-extension/commit/46a4e00cc98aa7e330da9331215652d340bd01a2))


### Documentation

* **contributing:** say pull requests go to dev first ([#73](https://github.com/wera-jobs/wera-extension/issues/73)) ([a522db3](https://github.com/wera-jobs/wera-extension/commit/a522db34e590e8db08190daa987791d8543df757))
* **readme:** point links at the wera-jobs org ([5792203](https://github.com/wera-jobs/wera-extension/commit/5792203d79da9a4de0ca5bc5b3ff86f43e3a55c3))
* **readme:** say how pilot users install the extension ([87b5cb2](https://github.com/wera-jobs/wera-extension/commit/87b5cb2202b24ff6a40ca83c38908deb72beb64b))

## [0.11.0](https://github.com/jessechumo/wera-extension/compare/wera-extension-v0.10.0...wera-extension-v0.11.0) (2026-10-31)


### Features

* **autofill:** attach the resume and cover letter on Jobvite ([ee23cb4](https://github.com/jessechumo/wera-extension/commit/ee23cb46a58efd8f872e75f3b1e5561e77f97caa))
* correct answers on more application systems, and what comes after applying ([e8c1c98](https://github.com/jessechumo/wera-extension/commit/e8c1c9880a511d9239b929c8193d345a484f1434))
* **detect:** carry "Apply with Wera" through Workday, Oracle and iCIMS ([fd3a489](https://github.com/jessechumo/wera-extension/commit/fd3a48937ecee04e9258f3c5437443f0dc301c22))
* **detect:** read iCIMS postings and Apply buttons in other languages ([7ccd4c6](https://github.com/jessechumo/wera-extension/commit/7ccd4c6321bb12ea3cb6eec05f8c509a97c0f943))
* **panel:** answer follow-up questions from the question before them ([9468a9d](https://github.com/jessechumo/wera-extension/commit/9468a9d1a86543f7e99b01c3194def544fc1cf5e))
* **panel:** enter all of Wera's guesses with one click ([1ddd13c](https://github.com/jessechumo/wera-extension/commit/1ddd13cacba9a14bf7fcdf6f9b463d5871d2c74c))
* **panel:** offer the next best match after applying ([985c3ce](https://github.com/jessechumo/wera-extension/commit/985c3ce239c48a0bd1f769252a9e36960d3bd042))
* **panel:** say when a site wants an account, and fill once past it ([42fa39f](https://github.com/jessechumo/wera-extension/commit/42fa39f24aefe560aef0cd49b5217262409d72df))


### Bug Fixes

* **autofill:** know a start date however it is asked ([d5e8e6d](https://github.com/jessechumo/wera-extension/commit/d5e8e6d40f396f47238a9c9c488ce1f122ba4d54))
* **autofill:** never call one degree another ([5edd7ea](https://github.com/jessechumo/wera-extension/commit/5edd7eae22343788da4dcb79638344ab24e95dc8))
* **autofill:** never take a namesake address from a search box ([bc4a51a](https://github.com/jessechumo/wera-extension/commit/bc4a51ae501d1f8a00974e73a87b0310aef85ee1))
* **autofill:** read a question through "e.g." and "U.S." ([29f1ac7](https://github.com/jessechumo/wera-extension/commit/29f1ac7095aeda59401139be4f193bf9ffdd8352))
* **autofill:** stop freezing the page on Workable ([8a3dbca](https://github.com/jessechumo/wera-extension/commit/8a3dbca9363aa1d0b3f90151120857a548070a29))
* **panel:** keep the page's address on a job the AI read ([44d34da](https://github.com/jessechumo/wera-extension/commit/44d34da1280193f285262568bb6ab72282500bca))


### Documentation

* **readme:** add follow-ups, sign-in walls, next match and new site rules ([edc1524](https://github.com/jessechumo/wera-extension/commit/edc1524e014e3a71ed005debda936da149f90e60))

## [0.10.0](https://github.com/jessechumo/wera-extension/compare/wera-extension-v0.9.0...wera-extension-v0.10.0) (2026-10-31)


### Features

* **panel:** apply from the posting, see why a job fits, tailor in one click ([#66](https://github.com/jessechumo/wera-extension/issues/66)) ([3cf4987](https://github.com/jessechumo/wera-extension/commit/3cf4987fbfe59e2bb5d567a0ac7fc8e7a12c11c8))
* stay off pages with no job, obey no traps for AI tools, fill smarter and apply in one press ([a6e36a3](https://github.com/jessechumo/wera-extension/commit/a6e36a31c4d23a9be15a3abb82512aeb55d1ebb2))
* **traps:** obey nothing a job page says to AI tools ([#62](https://github.com/jessechumo/wera-extension/issues/62)) ([e582130](https://github.com/jessechumo/wera-extension/commit/e5821309179b40ed86005dfd88acb771fff61936))


### Bug Fixes

* **classify:** fill a detail only where a label asks for just that ([#63](https://github.com/jessechumo/wera-extension/issues/63)) ([31ec654](https://github.com/jessechumo/wera-extension/commit/31ec654b9341a0394460617ab8c4fe9720d43d3f))
* **deps:** bump lucide-react ([#64](https://github.com/jessechumo/wera-extension/issues/64)) ([25b96cd](https://github.com/jessechumo/wera-extension/commit/25b96cdbee4f0716aa0abcd5640ab19bb4a89253))
* **detect:** show Wera only on positive evidence of a job ([#61](https://github.com/jessechumo/wera-extension/issues/61)) ([ef1cad3](https://github.com/jessechumo/wera-extension/commit/ef1cad3da7c822b9d88040bef9985de837d79c3c))

## [0.9.0](https://github.com/jessechumo/wera-extension/compare/wera-extension-v0.8.0...wera-extension-v0.9.0) (2026-10-28)


### Features

* remember answers on submit, write cover letters, never reuse another company's answer ([#58](https://github.com/jessechumo/wera-extension/issues/58)) ([45e0bed](https://github.com/jessechumo/wera-extension/commit/45e0bed15bbeabd88751b2e9aaa69e671da56c2f))

## [0.8.0](https://github.com/jessechumo/wera-extension/compare/wera-extension-v0.7.0...wera-extension-v0.8.0) (2026-10-28)


### Features

* stay off non-job pages; alert after applying, then close the tab ([#55](https://github.com/jessechumo/wera-extension/issues/55)) ([8028de7](https://github.com/jessechumo/wera-extension/commit/8028de740d035031b4a8ea6f411b4fd5880b3f4b))

## [0.7.0](https://github.com/jessechumo/wera-extension/compare/wera-extension-v0.6.0...wera-extension-v0.7.0) (2026-10-24)


### Features

* fill what Wera already knows, clear errors, diagnostics and a cleaner codebase ([#52](https://github.com/jessechumo/wera-extension/issues/52)) ([1f9acb2](https://github.com/jessechumo/wera-extension/commit/1f9acb2a3d7c262e1b13398a4d94d0ed1b9da587))


### Bug Fixes

* **deps:** bump lucide-react ([#50](https://github.com/jessechumo/wera-extension/issues/50)) ([cf35227](https://github.com/jessechumo/wera-extension/commit/cf35227dc2b0d2572e126304c372cd532f5176bc))

## [0.6.0](https://github.com/jessechumo/wera-extension/compare/wera-extension-v0.5.2...wera-extension-v0.6.0) (2026-10-22)


### Features

* **content:** site rules for Workday, Greenhouse, Lever and Ashby ([4a868ab](https://github.com/jessechumo/wera-extension/commit/4a868ab40f2e4e089a0bcad50e00067383f6d587))
* one Wera panel in the page replaces the side panel and the dock ([7f3a68b](https://github.com/jessechumo/wera-extension/commit/7f3a68b49a8c4de3f75f3d6289cad9be95a61abc))
* one Wera panel in the page, site rules, and the Wera button ([fcde353](https://github.com/jessechumo/wera-extension/commit/fcde3535b338876f9e199debb2982e49790bc7d6))
* **page:** the Wera button in open questions ([b12988e](https://github.com/jessechumo/wera-extension/commit/b12988ef1654f3fc1e8b0f4e9e7efe2342a1a866))


### Bug Fixes

* **content:** look site rules up afresh for each field ([426eed7](https://github.com/jessechumo/wera-extension/commit/426eed72a74b6e83c42ee3698e5f6556cd4ecfdd))
* **content:** tell job applications from contact, demo and checkout forms ([de4b495](https://github.com/jessechumo/wera-extension/commit/de4b495d68e6f1e70996a04caf5f66c0e792fec6))
* **panel:** open when an application loads after the page ([fb50f9c](https://github.com/jessechumo/wera-extension/commit/fb50f9ccfcbf9a3d983dc6eed8c4b29b97cc77ec))


### Documentation

* describe the Wera panel, site rules and the Wera button ([901d859](https://github.com/jessechumo/wera-extension/commit/901d859e5d96a8abb6163803e02b034f8d5fb2ff))

## [0.5.2](https://github.com/jessechumo/wera-extension/compare/wera-extension-v0.5.1...wera-extension-v0.5.2) (2026-10-22)


### Bug Fixes

* **autofill:** never fill or keep a start date that has passed ([ede51f8](https://github.com/jessechumo/wera-extension/commit/ede51f888bbd3aede67dc9c59e3f20f1da40551b))
* dock on Greenhouse job boards, faster dock, no past start dates ([1a10d90](https://github.com/jessechumo/wera-extension/commit/1a10d90a293d9d09372602bd78cc8b823d286791))
* **launcher:** keep the dock on pages that rebuild themselves, and show it sooner ([4b79411](https://github.com/jessechumo/wera-extension/commit/4b79411546cea15ed64eeb1256eccc36874e7099))

## [0.5.1](https://github.com/jessechumo/wera-extension/compare/wera-extension-v0.5.0...wera-extension-v0.5.1) (2026-10-22)


### Bug Fixes

* extension reload errors and the doubled side panel logo ([f2aee29](https://github.com/jessechumo/wera-extension/commit/f2aee29f7a4f52c11726bafddae82e8d9174b916))
* **sidepanel:** drop the logo Chrome's panel bar already shows ([1f80954](https://github.com/jessechumo/wera-extension/commit/1f8095482b72e5e79b1524bbf66a757ebe8d4515))
* stop quietly when the extension is reloaded under an open tab ([c37a310](https://github.com/jessechumo/wera-extension/commit/c37a3107189acce9d9ffb754b395ec883c07e592))

## [0.5.0](https://github.com/jessechumo/wera-extension/compare/wera-extension-v0.4.1...wera-extension-v0.5.0) (2026-10-22)


### Features

* follow the theme picked in the Wera dashboard ([b5815bb](https://github.com/jessechumo/wera-extension/commit/b5815bbb8ebf62e5ca022a2f30f47dcb535c9676))


### Bug Fixes

* fill Workday's search boxes, popup lists and date parts ([4f7f505](https://github.com/jessechumo/wera-extension/commit/4f7f5056214eb46631eb77af707f425912f0551e))
* leave follow-up questions alone, read accented labels ([23898ac](https://github.com/jessechumo/wera-extension/commit/23898ace4b41d0386c4faa90f67ae874f70d891b))
* remember self-identification the user answers on a form ([49de47a](https://github.com/jessechumo/wera-extension/commit/49de47a347a4324c11bf5a1a5710c08198bec927))
* side panel buttons and score ring look like the dashboard's ([5b08a33](https://github.com/jessechumo/wera-extension/commit/5b08a33b7e83dad4267378e6702920635b991dda))
* the dock on job pages wears Wera's design ([9ea1fd2](https://github.com/jessechumo/wera-extension/commit/9ea1fd288c766bb3915eecab52462e0cea99218c))


### Performance

* autofill without the waiting ([c19aac6](https://github.com/jessechumo/wera-extension/commit/c19aac6e72d8ebd697c2db1ba1445d4edf54c4b1))


### Documentation

* describe the dashboard theme, self-identification and Workday handling ([bdc5793](https://github.com/jessechumo/wera-extension/commit/bdc579363cf35ade3046f8f8a6382f46a9b44fcd))

## [0.4.1](https://github.com/jessechumo/wera-extension/compare/wera-extension-v0.4.0...wera-extension-v0.4.1) (2026-10-22)


### Bug Fixes

* fill everything Wera knows, the way a person would ([ea769cd](https://github.com/jessechumo/wera-extension/commit/ea769cde4753530bb5b4ef20f7ddb64b893615c8))

## [0.4.0](https://github.com/jessechumo/wera-extension/compare/wera-extension-v0.3.0...wera-extension-v0.4.0) (2026-10-21)


### Features

* one big Autofill button, and fill jobs into Wera ([86ae999](https://github.com/jessechumo/wera-extension/commit/86ae999d45f9a7b9e7ca34f9afa652b91e1ae7a3))
* put the cover letter and resume into the application ([391cde6](https://github.com/jessechumo/wera-extension/commit/391cde61bd61aa51b272dbbe0feae4a3aff731ed))
* spot job pages on any site and slide in the Wera dock ([dbaa44a](https://github.com/jessechumo/wera-extension/commit/dbaa44a8d554f05e5beadba2b600d5b73405d96d))


### Bug Fixes

* send each page request to its frame only ([8d4472c](https://github.com/jessechumo/wera-extension/commit/8d4472c381218d1ac4eec05166936a218f7c0bd4))

## [0.3.0](https://github.com/jessechumo/wera-extension/compare/wera-extension-v0.2.2...wera-extension-v0.3.0) (2026-10-20)


### Features

* **api:** client calls for saved answers, page suggestions, runs and resumes ([e949e47](https://github.com/jessechumo/wera-extension/commit/e949e4777793fc9ae60763b3e3a54c2d61a61ae7))
* **content:** plan a form page and fill only the approved values ([f93c21b](https://github.com/jessechumo/wera-extension/commit/f93c21b3339e0c69d211031b34666b58d170244f))
* guided autofill, Wera button, multi-page continue, resume editor ([a0d229f](https://github.com/jessechumo/wera-extension/commit/a0d229f46e1940d3f2bf554f039168298095ade2))
* guided autofill, Wera button, multi-page continue, resume editor ([7de1d98](https://github.com/jessechumo/wera-extension/commit/7de1d98def89bf026ca2db61351303b580c64602))
* **launcher:** show a Wera button on job pages ([7d7e740](https://github.com/jessechumo/wera-extension/commit/7d7e740bf713dee00a6162f3e4f3c54a4dc2d0a2))
* **letter:** choose the tone and length, and say what to stress ([f54e91d](https://github.com/jessechumo/wera-extension/commit/f54e91d4711c6921b52006eb19daabda292c0477))
* **resume:** create and edit your resume (CV) in the panel ([96dc9cf](https://github.com/jessechumo/wera-extension/commit/96dc9cfaccb7fb604016910f588b3fd3ed65db67))
* **sidepanel:** review every field before Wera fills it, then continue page by page ([9ad08f1](https://github.com/jessechumo/wera-extension/commit/9ad08f1e20cdd786d4b853bbf23ee0825df9e5b4))
* **sidepanel:** settings for the Wera button, AI suggestions and learning ([e960103](https://github.com/jessechumo/wera-extension/commit/e96010313d982fdf5df6ede13533130179638914))


### Bug Fixes

* autofill races found by CI ([8cb1d0a](https://github.com/jessechumo/wera-extension/commit/8cb1d0a429cbd59965c00777b5b80bcb48174452))
* **background:** register the Wera button one sync at a time ([8345357](https://github.com/jessechumo/wera-extension/commit/83453576b0aaa1bfc8a9688a06ac0ae72573fb08))
* **sidepanel:** wait for an embedded form instead of filling the page around it ([1d6a21b](https://github.com/jessechumo/wera-extension/commit/1d6a21b2c7df01a144e61b9eeaed38c3c3640495))


### Documentation

* describe guided autofill, the Wera button, learning and the resume editor ([b8a4f38](https://github.com/jessechumo/wera-extension/commit/b8a4f380a35e160b8156b3efa71dba39b05ecc25))

## [0.2.2](https://github.com/jessechumo/wera-extension/compare/wera-extension-v0.2.1...wera-extension-v0.2.2) (2026-10-19)


### Documentation

* redraw architecture diagrams with logos and legends ([d312a4e](https://github.com/jessechumo/wera-extension/commit/d312a4eb7beda65c9f810d8f1faa0ea9a86868bb))
* redraw architecture diagrams with logos and legends ([d80d337](https://github.com/jessechumo/wera-extension/commit/d80d3376f6bb0f48ba3702c3faf0c83df8edaeb4))

## [0.2.1](https://github.com/jessechumo/wera-extension/compare/wera-extension-v0.2.0...wera-extension-v0.2.1) (2026-10-19)


### Bug Fixes

* **content:** answer the side panel when filling a form fails ([f5a9f99](https://github.com/jessechumo/wera-extension/commit/f5a9f999825ad622c0431c8573f3b80b9c16a1a7))


### Documentation

* add a contributing guide and editorconfig ([300fbbe](https://github.com/jessechumo/wera-extension/commit/300fbbeeb794ccef6a875f08426a9e01c8c7321b))
* **diagrams:** redraw the architecture diagrams in Excalidraw ([ca0fb77](https://github.com/jessechumo/wera-extension/commit/ca0fb7731bf217905ea36be39e816f0cc08b9e90))

## [0.2.0](https://github.com/jessechumo/wera-extension/compare/wera-extension-v0.1.0...wera-extension-v0.2.0) (2026-10-17)


### Features

* add the Wera icon in every size Chrome needs ([215a8a1](https://github.com/jessechumo/wera-extension/commit/215a8a181aaf6b46bf5e5be936225ca60c24e312))
* **apply:** add missing details in place and draft answers for the posting ([630998a](https://github.com/jessechumo/wera-extension/commit/630998aa679fcb78f8d978f510c7a8e08d8cbee7))
* **background:** keyboard shortcuts and a fill menu item ([feebb9f](https://github.com/jessechumo/wera-extension/commit/feebb9f8da49ab1a79b9d4267a650d18578167c5))
* **brand:** use the dashboard's logo and wordmark font ([6fc58fd](https://github.com/jessechumo/wera-extension/commit/6fc58fdbaf2cdec59009b394bdbc635be73c84d0))
* connect the extension to the Wera dashboard ([fcf77f9](https://github.com/jessechumo/wera-extension/commit/fcf77f9040ea1bc2728996ea816b09a63ba935da))
* **content:** fill dependent fields, custom dropdowns and checked values ([c4846b4](https://github.com/jessechumo/wera-extension/commit/c4846b4e4ef765bb0fac8a8005e46e3a4bf4f35e))
* **content:** fill forms in embedded frames and shadow roots ([4f66c85](https://github.com/jessechumo/wera-extension/commit/4f66c85e07e675034bf73dac9c9ecc78e2dcc1f7))
* **content:** fill forms in embedded frames and shadow roots ([eb48ed8](https://github.com/jessechumo/wera-extension/commit/eb48ed8ec32ee81fc67fb81b4de355b04589be4d))
* **content:** notice new form steps and submitted applications ([7ba4a5f](https://github.com/jessechumo/wera-extension/commit/7ba4a5f27413f827741c7ca161184bf3c264239f))
* **content:** read job pages and fill application forms ([a3f804b](https://github.com/jessechumo/wera-extension/commit/a3f804b9547eaeb96d4cdd2a7fd2209bc171a53e))
* **resume:** use Wera's tailored one-page resumes in the side panel ([6bf358d](https://github.com/jessechumo/wera-extension/commit/6bf358da6216a60a6225f7426ec117edfffe2415))
* **resume:** use Wera's tailored one-page resumes in the side panel ([6a38a1a](https://github.com/jessechumo/wera-extension/commit/6a38a1af2dc7949dc3c89cd25951738d73ce7e5d))
* **shared:** tracker status, H-1B data and a local answer memory ([67827b7](https://github.com/jessechumo/wera-extension/commit/67827b753f624d67468e8f61016a9e816a2ad8d4))
* **sidepanel:** add the side panel: sign in, job, apply, letter, resume ([49ff2e5](https://github.com/jessechumo/wera-extension/commit/49ff2e57f4145db8894ff876c5dcfd341e1a7138))
* **sidepanel:** clearer job card, a no-job state and tab markers ([ab344d7](https://github.com/jessechumo/wera-extension/commit/ab344d7f4bfe7bf59fda5428852ae8da25f8a25b))
* **sidepanel:** clearer job card, a no-job state and tab markers ([9af4117](https://github.com/jessechumo/wera-extension/commit/9af4117af2fbb35cf66f110ab0f68080bcaa3c68))
* **sidepanel:** fill each step, mark applied, reuse answers, H-1B ([9583e65](https://github.com/jessechumo/wera-extension/commit/9583e6575310d2f0f2eae49174047cf829249722))
* **sidepanel:** follow reloads and in-page navigation ([8c7a326](https://github.com/jessechumo/wera-extension/commit/8c7a32693d4a41d1b6ac1873c0a36822b5270549))
* **sidepanel:** keep the job when moving to its application form ([e9f1241](https://github.com/jessechumo/wera-extension/commit/e9f1241c50d1cc826360d25dff7e0c178b99937a))


### Bug Fixes

* e2e passes again, narrow panel guard, React 19 / Vite 8 ([06d8824](https://github.com/jessechumo/wera-extension/commit/06d88243bdb488d57456e140ce1dcd5c499c3976))
* **resume:** link to the resume in the profile's Resume tab ([0407073](https://github.com/jessechumo/wera-extension/commit/0407073d129dd647d4ee61a18cb13acb0871b816))
* **sidepanel:** never scroll sideways in a narrow panel ([bea2b89](https://github.com/jessechumo/wera-extension/commit/bea2b89e5ac648d3f642f37a7ae23a9f85629369))


### Refactoring

* **sidepanel:** reset state during render instead of in effects ([1378a3d](https://github.com/jessechumo/wera-extension/commit/1378a3d746c4b493508fc930154c9aff91bb3b7d))


### Documentation

* add the README and an architecture diagram ([5093468](https://github.com/jessechumo/wera-extension/commit/5093468ca97d1145aea06afa97867b2e7cf9ec27))
* describe embedded forms, page following and the dashboard bridge ([67c6243](https://github.com/jessechumo/wera-extension/commit/67c624351b181ad5911a574f2a70eed1f182cf60))
* describe tailored resumes and which resume Fill attaches ([87d2009](https://github.com/jessechumo/wera-extension/commit/87d2009ee18ed56ed30f871a334a24949e3b9476))
* plan Wera for Chrome ([0eaf89b](https://github.com/jessechumo/wera-extension/commit/0eaf89b4697a08c2d55161879d3c24fb977cd561))
