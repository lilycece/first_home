// 그림책 페이지. image 경로에 webp를 넣으면 그 그림이 보이고, 없으면 이야기 카드의 SVG가 대신 나온다.
window.STORYBOOK = {
  spring: {
    title: "큰곰과 작은곰",
    find: "ursa-major",
    trace: "play.html#shape-ursa",
    pages: [
      { image: "images/stories/ursa-01.webp", lines: ["봄밤 북쪽 하늘에는 엄마 곰과 아기 곰이 함께 살아요."] },
      { image: "images/stories/ursa-02.webp", lines: ["큰곰의 꼬리와 엉덩이는 국자처럼 생긴 북두칠성이에요."] },
      { image: "images/stories/ursa-03.webp", lines: ["국자 그릇과 손잡이, 별이 일곱 개예요."] },
      { image: "images/stories/ursa-04.webp", lines: ["아기 곰은 별이 흐려 잘 안 보여요.", "꼬리 끝의 북극성부터 찾아요."] },
      { image: "images/stories/ursa-05.webp", lines: ["국자 끝의 메라크와 두베를 이은 쪽으로 가요."] },
      { image: "images/stories/ursa-06.webp", lines: ["그 거리의 약 다섯 배를 가면 북극성이 있어요."] },
      { image: "images/stories/ursa-07.webp", lines: ["북극성은 거의 그 자리에 머물러서, 길을 잃지 않게 도와줘요."] }
    ]
  },
  summer: {
    title: "견우와 직녀",
    find: "lyra",
    trace: "play.html#shapes",
    pages: [
      { image: "images/stories/vega-01.webp", lines: ["옛날, 천을 짜던 직녀와 소를 치던 견우가 서로 좋아하게 되었어요."] },
      { image: "images/stories/vega-02.webp", lines: ["둘은 은하수를 사이에 두고 떨어져, 일 년에 한 번만 만나요."] },
      { image: "images/stories/vega-03.webp", lines: ["음력 칠월 칠석이 되면 까치와 까마귀가 다리를 놓아 준대요."] },
      { image: "images/stories/vega-04.webp", lines: ["직녀의 별은 베가예요.", "여름 밤 머리 위에서 가장 밝아요."] },
      { image: "images/stories/vega-05.webp", lines: ["견우의 별은 알타이르예요.", "양옆에 작은 별이 하나씩 있어요."] },
      { image: "images/stories/vega-06.webp", lines: ["은하수를 두고 두 별이 마주 보고 있어요."] },
      { image: "images/stories/vega-07.webp", lines: ["베가, 알타이르, 데네브를 이으면 여름의 대삼각형이에요."] }
    ]
  },
  autumn: {
    title: "안드로메다 공주",
    find: "andromeda",
    trace: "play.html#shape-cassiopeia",
    pages: [
      { image: "images/stories/andromeda-01.webp", lines: ["가을 하늘에는 공주 안드로메다와 엄마 카시오페이아가 있어요."] },
      { image: "images/stories/andromeda-02.webp", lines: ["엄마는 별 다섯 개로 된 W 모양 의자에 앉아 있어요."] },
      { image: "images/stories/andromeda-03.webp", lines: ["곁에는 날개 달린 말, 페가수스의 큰 네모가 있어요."] },
      { image: "images/stories/andromeda-04.webp", lines: ["네모의 한 꼭짓점 알페라츠에서 공주 별이 이어져요."] },
      { image: "images/stories/andromeda-05.webp", lines: ["미라크, 알마크가 줄지어 있으면 안드로메다자리예요."] },
      { image: "images/stories/andromeda-06.webp", lines: ["공주 별 옆에는 아주 멀리 있는 안드로메다은하가 숨어 있어요."] },
      { image: "images/stories/andromeda-07.webp", lines: ["어두운 밤이면 그 은하는 작은 솜뭉치처럼 희미하게 빛난대요."] },
      { image: "images/stories/andromeda-08.webp", lines: ["그 빛은 약 250만 년 동안 날아온 빛이에요."] }
    ]
  },
  winter: {
    title: "사냥꾼 오리온",
    find: "orion",
    trace: "play.html#shape-orion",
    pages: [
      { image: "images/stories/orion-01.webp", lines: ["겨울 밤, 용감한 사냥꾼 오리온이 남쪽 하늘에 서 있어요."] },
      { image: "images/stories/orion-02.webp", lines: ["허리에 나란한 별 세 개가 있어, 누구보다 찾기 쉬워요."] },
      { image: "images/stories/orion-03.webp", lines: ["그 세 별이 오리온의 허리띠예요."] },
      { image: "images/stories/orion-04.webp", lines: ["한쪽 어깨는 붉은 별 베텔게우스예요.", "따뜻한 불빛처럼 보여요."] },
      { image: "images/stories/orion-05.webp", lines: ["발끝은 파란 별 리겔이에요.", "차갑고 맑게 빛나요."] },
      { image: "images/stories/orion-06.webp", lines: ["허리띠를 왼쪽 아래로 따라가면 시리우스가 나와요."] },
      { image: "images/stories/orion-07.webp", lines: ["시리우스는 밤하늘 별 중에서 가장 밝아요.", "큰개의 코예요."] },
      { image: "images/stories/orion-08.webp", lines: ["베텔게우스와 시리우스, 프로키온을 이으면 겨울의 대삼각형이에요."] }
    ]
  }
};
