/**
 * Nội dung biên tập cho danh mục hành trình Việt Nam. Slug và mã nhận diện dữ liệu
 * kiểm thử nằm ở bộ seed, giúp giữ giá và lịch khởi hành độc lập với nội dung.
 */
const introductions = {
  'ha-long-du-thuyen': 'Rời Hà Nội vào buổi sáng và lên tàu khi tới Hạ Long. Từ boong tàu, những cụm đảo đá lần lượt mở ra ở hai bên, để lại đủ thời gian cho bạn ngắm vịnh và làm quen với nhịp di chuyển trên mặt nước. Buổi chiều có thể chèo kayak tùy điều kiện vận hành. Hoàng hôn và bữa sáng hôm sau đều dành cho khoảng thời gian trên tàu.\n\nChương trình phù hợp với người muốn dành trọn một đêm trên vịnh. Nếu đi cùng trẻ nhỏ hoặc dễ say sóng, hãy hỏi điều hành trước về bố trí cabin và cách di chuyển giữa bến với tàu.',
  'da-nang-hoi-an': 'Chuyến đi kết hợp hai nhịp du lịch khác nhau. Bạn dành ngày đầu cho thành phố biển Đà Nẵng, từ thời gian nhận phòng đến một buổi tối tự do. Ngày tiếp theo dành cho Hội An, với đoạn đi bộ qua các dãy nhà cổ, điểm dừng ở một cửa hàng thủ công và thời gian thưởng thức ẩm thực địa phương khi phố lên đèn.\n\nLịch trình có khoảng trống để bạn chọn điểm ăn uống và nghỉ chân. Hãy mang giày đi bộ, một túi nhỏ đựng nước và áo mỏng nếu dự định ở ngoài trời đến tối.',
  'ninh-binh-trang-an': 'Ngày đầu ở Ninh Bình dành cho mặt nước và những dãy núi đá vôi nhìn từ thuyền. Sau khi nhận phòng, bạn có thời gian nghỉ và dùng bữa. Sáng hôm sau đổi sang góc nhìn gần hơn, từ đường làng đến những đoạn đạp xe ngắn qua cánh đồng khi điều kiện cho phép.\n\nChuyến đi phù hợp với người thích dành thời gian ở ngoài trời và muốn trở về Hà Nội sau một đêm. Khách có hạn chế vận động nên trao đổi trước về việc lên xuống thuyền và phương án dạo bộ thay cho đạp xe.',
  'sa-pa-ban-lang': 'Sau khi đến Sa Pa, ngày đầu tiên dành cho việc nghỉ ngơi và làm quen với địa hình thị trấn. Trọng tâm của chuyến đi là ngày tham quan bản làng cùng hướng dẫn viên, với đường đi được điều chỉnh theo thể lực của nhóm và thời tiết. Trên đường có thời gian dừng nhìn xuống thung lũng, ghé cửa hàng thủ công và tìm hiểu sinh hoạt địa phương.\n\nBạn nên mang giày có đế bám và quần áo có thể mặc theo lớp. Trước khi khởi hành, hãy trao đổi với điều hành nếu cần lộ trình ngắn hơn hoặc muốn biết đoạn đường có dốc hay bậc đá.',
  'phu-quoc-bien-xanh': 'Bắt đầu từ điểm đón trên đảo, hành trình dành chiều đầu tiên để nhận phòng và làm quen với khu vực lưu trú. Ngày thứ hai có một khoảng tham quan trên đảo và thời gian riêng để dạo biển, nghỉ ngơi hoặc tìm một quán ăn địa phương. Sáng cuối chuyến đi dành cho bữa sáng, trả phòng và di chuyển về điểm hẹn.\n\nĐây là lựa chọn cho người thích kỳ nghỉ có thời gian tự do. Hãy hỏi điều hành về điểm đón, thời gian di chuyển giữa các khu vực và phương án thay thế khi hoạt động bên biển bị ảnh hưởng bởi thời tiết.',
  'da-lat-thanh-pho-thong': 'Một chuyến đi ba ngày để đi bộ quanh hồ Xuân Hương, nhìn kỹ kiến trúc nhà ga và tìm một quán cà phê hợp với nhịp của mình. Chương trình dành thời gian nhận phòng và nghỉ ngơi ở ngày đầu, rồi gom các điểm tham quan vào ngày tiếp theo. Buổi sáng cuối chuyến tương đối thoáng để dạo khu trung tâm hoặc mua quà.\n\nCách bố trí này phù hợp với gia đình và nhóm bạn thích ít điểm dừng. Nếu đi cùng trẻ nhỏ hoặc người lớn tuổi, hãy trao đổi trước về đoạn đường đi bộ và khoảng cách từ xe đến mỗi điểm.',
  'ha-long-cuoi-tuan': 'Dành một cuối tuần để ngắm cảnh vịnh từ tàu ban ngày và nghỉ một đêm tại thành phố Hạ Long. Sau khi về bến, bạn có thời gian tắm rửa, dùng bữa và chọn cách thư giãn. Sáng hôm sau phù hợp cho một đoạn dạo biển hoặc một bữa sáng thong thả trước giờ về Hà Nội.\n\nChương trình gọn cho gia đình muốn trải nghiệm đi tàu nhưng thích kết thúc ngày ở khách sạn. Nên chuẩn bị một túi nhỏ mang lên tàu và hỏi điều hành về cách gửi hành lý lớn.',
  'hoi-an-cham-rai': 'Ở lại Hội An một đêm để thấy phố thay đổi từ khi trời còn sáng đến lúc đèn lồng bật lên. Sau khi nhận phòng, bạn có thể đi một vòng qua các phố nhỏ, dành thời gian ở xưởng thủ công và chọn bữa tối theo sở thích. Buổi sáng kế tiếp dành cho cà phê hoặc đi bộ gần nơi lưu trú.\n\nHai ngày vừa đủ cho người muốn tập trung vào Hội An trong chuyến đi miền Trung. Nên mang hành lý gọn nếu phải đi bộ một đoạn từ chỗ xe đón đến khách sạn.',
  'sa-pa-nghi-duong': 'Chuyến đi dành phần lớn thời gian cho trung tâm Sa Pa và nơi lưu trú. Sau khi đến, bạn có thể nghỉ ngơi, đi bộ một đoạn ngắn hoặc tìm một góc nhìn ra núi khi trời quang. Sáng hôm sau không có cung đi bộ dài, nên bạn chủ động dùng bữa rồi trả phòng theo giờ hẹn.\n\nPhù hợp với nhóm muốn đổi không khí trong hai ngày và ưu tiên nhịp đi nhẹ. Hãy hỏi về độ dốc đoạn đường tới nơi lưu trú nếu trong nhóm có người cần hỗ trợ di chuyển.'
};

const dayTitles = {
  'ha-long-du-thuyen': ['Lên du thuyền, khám phá vịnh', 'Buổi sáng trên vịnh, trở về Hà Nội'],
  'da-nang-hoi-an': ['Đến Đà Nẵng, nghỉ ngơi bên biển', 'Phố cổ và đèn lồng Hội An', 'Buổi sáng tự do, trả khách tại Đà Nẵng'],
  'ninh-binh-trang-an': ['Đi thuyền ở Tràng An', 'Dạo đường làng, trở về Hà Nội'],
  'sa-pa-ban-lang': ['Hà Nội đến Sa Pa', 'Đi bộ qua bản làng', 'Buổi sáng ở thị trấn, trở về Hà Nội'],
  'phu-quoc-bien-xanh': ['Đón khách tại đảo, nghỉ ngơi bên biển', 'Tham quan đảo và thời gian tự do', 'Mua quà, trả phòng và trả khách'],
  'da-lat-thanh-pho-thong': ['Đến Đà Lạt, dạo hồ Xuân Hương', 'Nhà ga và một buổi chiều cà phê', 'Dạo trung tâm, trả phòng'],
  'ha-long-cuoi-tuan': ['Du ngoạn trên vịnh, nghỉ tại thành phố', 'Dạo biển, trở về Hà Nội'],
  'hoi-an-cham-rai': ['Đến Hội An, dạo phố lên đèn', 'Buổi sáng trong phố cổ, về Đà Nẵng'],
  'sa-pa-nghi-duong': ['Nhận phòng và dạo thị trấn', 'Bữa sáng ở Sa Pa, trở về Hà Nội']
};

const articleCopy = {
  'ha-long': {
    title: 'Chuẩn bị gì cho một đêm trên vịnh Hạ Long?',
    summary: 'Cách chọn chuyến du thuyền, xếp hành lý và sắp xếp một ngày trên vịnh để cả nhóm có thời gian ngắm cảnh, nghỉ ngơi.',
    sections: [
      ['Chọn giữa chuyến trong ngày và ngủ trên tàu', 'Hãy bắt đầu từ khoảng thời gian bạn muốn dành trên mặt nước. Chuyến ban ngày hợp với nhóm muốn dùng bữa tối và nghỉ tại thành phố. Một đêm trên tàu cho bạn thêm khoảng thời gian sau khi các hoạt động trong ngày kết thúc, cũng như một buổi sáng để ngắm vịnh từ boong. Hỏi trước về lối lên tàu, số người mỗi cabin và thời điểm trở lại bến nếu bạn còn chuyến xe nối tiếp.'],
      ['Giữ một túi gọn bên mình', 'Đặt điện thoại, giấy tờ và một bộ đồ khô trong túi chống nước hoặc túi có khóa kín. Áo khoác nhẹ và giày có đế bám hữu ích khi boong ẩm hoặc có gió. Nếu lịch trình có kayak, chuẩn bị quần áo nhanh khô và để các vật dễ rơi lại trong cabin. Mỗi người nên tự giữ một bình nước; đừng chờ tới lúc lên tàu mới chia đồ dùng cá nhân.'],
      ['Để lịch trên vịnh có khoảng trống', 'Ngay sau khi nhận cabin, dành vài phút nghe phổ biến an toàn và xác định nơi để áo phao. Giữa các hoạt động, lên boong ngồi một lúc hoặc nhìn cảnh qua cửa sổ; đó cũng là một cách trải nghiệm vịnh. Khi thời tiết thay đổi, nghe hướng dẫn của thủy thủ đoàn trước khi di chuyển ra boong hay xuống phương tiện nhỏ.'],
      ['Chốt các chi tiết trước khi rời nhà', 'Kiểm tra địa điểm và khung giờ đón, hành lý mang theo, suất ăn có cần báo trước và điểm cuối chuyến. Nếu bạn dễ say sóng hoặc đi cùng trẻ em, nói với điều hành trước để được tư vấn cabin và lịch trình phù hợp. Dành thêm thời gian giữa lúc về bến và giờ hẹn tiếp theo để chủ động nếu chuyến tàu đổi lịch.']
    ]
  },
  'hoi-an': {
    title: 'Một ngày đi bộ ở Hội An, từ buổi sớm đến khi phố lên đèn',
    summary: 'Gợi ý đi bộ qua phố cổ theo từng khung giờ, có điểm nghỉ và khoảng thời gian dành cho ẩm thực, cửa hàng thủ công.',
    sections: [
      ['Dành buổi sáng cho một vòng đi bộ ngắn', 'Bắt đầu từ nơi lưu trú hoặc điểm xe trả khách, chọn một cụm phố để khám phá trước. Dãy nhà liền nhau có nhiều chi tiết dễ bỏ qua khi đi nhanh, từ cửa gỗ đến biển tên và những khoảng sân nhỏ. Đi chậm cũng giúp bạn nhận ra lối nào có bóng râm và chỗ nào thuận tiện để hẹn cả nhóm gặp lại.'],
      ['Ghé một cửa hàng thủ công', 'Thay vì ghé nhiều điểm chỉ để chụp hình, hãy chọn một cửa hàng bạn thực sự muốn tìm hiểu. Nếu có hoạt động làm đồ thủ công, hỏi thời lượng và chi phí trước, rồi dành đủ thời gian để người hướng dẫn chỉ từng bước. Hỏi ý kiến chủ tiệm khi muốn chụp người làm việc hoặc dùng thiết bị quay trong cửa hàng.'],
      ['Nghỉ trưa trước khi trở lại phố', 'Xếp bữa trưa và một điểm nghỉ vào giữa ngày. Nếu nhóm có trẻ nhỏ, đây là lúc thay áo, uống nước và kiểm tra xem mọi người còn muốn đi bộ bao lâu. Khi trời mưa, chọn lộ trình ngắn quanh nơi lưu trú hoặc ghé một quán ăn. Mang giày dễ đi trên nền ướt và một túi nhỏ để giữ điện thoại khô.'],
      ['Đi bộ ven sông lúc chiều muộn', 'Tới gần bờ sông khi trời bắt đầu dịu, rồi đi bộ trở lại qua các con phố khi đèn lồng bật lên. Chọn trước một nơi dễ nhận biết để hẹn nhau nếu nhóm tách ra ăn tối. Nếu ngủ lại Hội An, sáng hôm sau bạn có thể trở lại góc phố mình thích và dành thời gian cho một bữa sáng trước giờ trả phòng.']
    ]
  },
  'ninh-binh': {
    title: 'Một ngày ở Tràng An: đi thuyền và dạo đường làng',
    summary: 'Cách sắp xếp chuyến thuyền, chuẩn bị đồ ngoài trời và chọn đoạn đường bộ hoặc đạp xe phù hợp ở Ninh Bình.',
    sections: [
      ['Để chuyến thuyền là hoạt động chính', 'Chọn khung giờ đi thuyền phù hợp để bạn có thời gian dùng bữa, nghỉ ngơi và chủ động khi bến đông. Mỗi người thích một kiểu trải nghiệm khác nhau. Có người muốn nhìn cảnh từ mặt nước, có người muốn dành nhiều thời gian ở những điểm dừng. Trao đổi với nhân viên tại bến về thời lượng và lối lên xuống trước khi chọn tuyến.'],
      ['Mang vừa đủ để hai tay được rảnh', 'Một túi đeo gọn đựng nước, khăn mỏng, áo mưa và túi kín cho điện thoại là đủ cho phần lớn chuyến đi. Để giày chắc chân khi bước qua các bậc gần bến. Khi đã ngồi ổn định, mặc áo phao theo hướng dẫn, giữ tay chân trong lòng thuyền và tránh đứng dậy để đổi chỗ hoặc chụp ảnh.'],
      ['Chọn một vòng đi bộ hoặc đạp xe ngắn', 'Sau chuyến thuyền, nghỉ ăn trưa rồi chọn đoạn đường quanh nơi lưu trú nếu cả nhóm còn sức. Trước khi thuê xe đạp, thử phanh, hỏi đường trở lại và đi từng hàng khi gặp đường hẹp. Một vòng đi bộ là phương án dễ điều chỉnh nếu người lớn tuổi cần dừng nghỉ hoặc trời có mưa. Giữ lối đi thông thoáng và xin phép khi muốn bước vào ruộng hay sân nhà.'],
      ['Nếu ở lại sau chuyến thuyền', 'Dành buổi tối cho bữa ăn và nghỉ chân. Sáng hôm sau, chọn một điểm gần nơi lưu trú, rồi về để thu xếp hành lý trước giờ đón. Khi mua vé hoặc đặt xe riêng, xem trước điểm hẹn trên bản đồ và lưu số liên lạc của điều hành để xử lý việc đổi lịch.']
    ]
  },
  'sa-pa': {
    title: 'Đi bộ ở Sa Pa: cách chọn cung đường vừa sức',
    summary: 'Chuẩn bị một ngày đi bản với hướng dẫn viên, từ giày, áo khoác đến cách điều chỉnh lịch khi đường ướt hoặc tầm nhìn kém.',
    sections: [
      ['Mô tả sức đi của cả nhóm', 'Khi hỏi về tour đi bản, cho điều hành biết nhóm từng đi bộ bao lâu trong một ngày và có ai cần nghỉ thường xuyên. Hỏi thêm về độ dốc, mặt đường, bậc đá và vị trí xe có thể đón về. Các chi tiết này giúp bạn hình dung chuyến đi rõ hơn chỉ nhìn số kilômét. Nếu có người dễ đau gối, nên ưu tiên cung ngắn và có đường quay lại.'],
      ['Chuẩn bị cho đường ẩm và gió lạnh', 'Chọn một đôi giày đã quen chân và có đế bám. Xếp áo mưa, áo giữ ấm nhẹ, một đôi tất khô và đồ ăn vừa đủ trong túi nhỏ. Khi nghỉ lâu, mặc thêm áo trước khi cơ thể nguội. Đựng giấy tờ và điện thoại trong túi kín, nhất là khi phải xuống dốc hoặc dùng cả hai tay để giữ thăng bằng.'],
      ['Tôn trọng người đang sinh sống trên đường đi', 'Khi qua bản, đi trên lối có sẵn và đứng gọn vào một bên nếu gặp người mang hàng hoặc xe máy. Hỏi hướng dẫn viên về chỗ có thể nghỉ chân. Khi muốn chụp ảnh người hay vào sân nhà, hãy hỏi trước. Nếu mua sản phẩm thủ công, dành thời gian nghe người bán giải thích về cách làm và chất liệu.'],
      ['Thống nhất phương án nếu phải đổi lịch', 'Hỏi điều hành trước một lựa chọn ít dốc hoặc gần điểm đón hơn. Khi mưa hoặc có sương dày, cả nhóm có thể chọn dạo thị trấn, ghé một cửa hàng thủ công rồi nghỉ sớm. Ruộng bậc thang đổi màu theo mùa và rất khác nhau giữa các ngày thời tiết, nên chọn lịch theo hoạt động mình thích và khả năng di chuyển.']
    ]
  },
  'phu-quoc': {
    title: 'Phú Quốc trong ba ngày: dành thời gian cho biển và bữa ăn địa phương',
    summary: 'Gợi ý chia ngày theo khu vực, chọn hoạt động biển phù hợp và chuẩn bị phương án trên bờ khi thời tiết đổi.',
    sections: [
      ['Ngày đầu ở gần nơi lưu trú', 'Sau khi tới đảo, nên dành thời gian di chuyển, nhận phòng và ăn nhẹ trước khi chọn hoạt động chiều. Nếu nơi lưu trú ở gần biển, một đoạn dạo ngắn là đủ để nhận ra lối xuống bãi, chỗ để đồ và khu vực cần lưu ý. Nếu đi cùng trẻ em, thống nhất trước chỗ tập trung và người trông mỗi bé khi cả nhóm xuống nước.'],
      ['Gom các điểm tham quan theo khu vực', 'Chọn một hoạt động chính cho ngày giữa chuyến, chẳng hạn một chuyến đi biển có hướng dẫn hoặc một buổi tìm hiểu sản phẩm địa phương. Xem các điểm nằm gần nhau trên bản đồ và đặt bữa trưa ở giữa lịch. Dành khoảng thời gian trống cho việc di chuyển, thay đồ sau khi tắm biển hoặc nghỉ khi trời nóng.'],
      ['Hỏi điều kiện trước khi xuống nước', 'Kiểm tra với đơn vị tổ chức về thời tiết, giới hạn khu vực bơi, thiết bị an toàn và phương án đổi lịch. Khi quan sát sinh vật biển, giữ khoảng cách, tránh chạm hoặc mang bất cứ thứ gì khỏi môi trường sống. Chuẩn bị túi để mang rác trở lại nơi thu gom. Nếu biển động, ưu tiên dạo quanh khu lưu trú, ghé quán ăn hoặc dành một buổi nghỉ.'],
      ['Chừa thời gian cho ngày rời đảo', 'Dùng buổi sáng cho một bữa ăn gần nơi ở hay mua món quà nhỏ. Xác nhận lại giờ trả phòng, xe đón và thời gian cần có mặt tại sân bay hoặc bến. Nếu cần gửi hành lý sau khi trả phòng, hỏi nơi lưu trú từ hôm trước để cả nhóm có thể đi ăn hoặc dạo bộ mà không phải mang theo vali.']
    ]
  },
  'da-lat': {
    title: 'Đà Lạt cùng gia đình: cách xếp lịch để ai cũng có thời gian nghỉ',
    summary: 'Lịch gợi ý quanh hồ Xuân Hương và nhà ga, kèm cách chọn quãng đi bộ, bữa ăn và áo khoác cho từng thành viên.',
    sections: [
      ['Bắt đầu bằng một buổi chiều quanh hồ', 'Ngày tới Đà Lạt, nhận phòng và để hành lý xuống trước khi đi tham quan. Chọn một đoạn ngắn quanh hồ Xuân Hương hoặc một quán gần nơi lưu trú cho cả nhà gặp nhau. Nếu đi cùng người lớn tuổi hay trẻ nhỏ, xác định trước nơi có thể gọi xe quay về và chọn điểm dừng có ghế ngồi.'],
      ['Dành đủ thời gian cho nhà ga', 'Ghé nhà ga khi cả nhóm đã nghỉ đủ, dành thời gian quan sát kiến trúc và chụp ảnh từ các khu vực được phép. Nếu muốn đi tàu hoặc tham gia hoạt động có vé, hỏi trực tiếp về giờ, thời lượng và chỗ ngồi trước khi sắp xếp phần còn lại của ngày. Sau đó có thể chọn một quán cà phê hoặc bữa ăn gần khu vực thay vì nối thêm nhiều điểm xa.'],
      ['Chuẩn bị quần áo theo lớp', 'Mang áo giữ ấm nhẹ, áo mưa gọn và giày dễ đi. Chia nước, khăn và đồ ăn nhẹ giữa túi của các thành viên để có thể dừng nghỉ ở bất cứ đâu. Hỏi trước nhà hàng về nhu cầu ăn uống của trẻ hoặc người có dị ứng, đồng thời dự trù thời gian ngồi nghỉ sau bữa.'],
      ['Giữ buổi sáng cuối chuyến đơn giản', 'Chọn một bữa sáng ở gần nơi ở hoặc đi mua quà trước khi trả phòng. Nếu lịch có trẻ ngủ trưa hoặc chuyến xe phải đi sớm, để hoạt động này linh hoạt. Trước khi xác nhận tour, hỏi điều hành về đoạn đường từ chỗ xe dừng tới từng điểm và phương án khi mưa, để cả nhà biết trước mức độ vận động trong ngày.']
    ]
  }
};

/** Văn bản thuần có tiêu đề đoạn để trang bài viết và HTML cho công cụ tìm kiếm trình bày được theo mục. */
function articleFields(key) {
  const { title, summary, sections } = articleCopy[key];
  return {
    title,
    summary,
    content: sections.map(([heading, paragraph]) => `## ${heading}\n\n${paragraph}`).join('\n\n'),
    meta_title: title,
    meta_description: summary
  };
}

function tourFields(item) {
  return {
    description: introductions[item.slug],
    included_services: [
      'Xe đưa đón và di chuyển theo lịch trình',
      item.slug === 'ha-long-du-thuyen' ? 'Một đêm lưu trú trên du thuyền' : 'Lưu trú theo hành trình',
      'Hướng dẫn viên tại các điểm trong chương trình',
      'Các bữa ăn được ghi trong chương trình đã xác nhận'
    ].join('\n'),
    excluded_services: 'Di chuyển tự túc đến điểm đón\nChi tiêu cá nhân\nVé và dịch vụ tự chọn ngoài chương trình',
    cancellation_policy: 'Bạn có thể hủy đơn trước giờ khởi hành từ trang chi tiết đơn đặt tour. Nếu đơn đã thanh toán, hệ thống ghi nhận yêu cầu hoàn tiền để điều hành xử lý.'
  };
}

function scheduleFields(item) {
  return {
    meeting_point: `Điểm hẹn tại ${item.origin}. Điều hành xác nhận địa chỉ cụ thể trước ngày đi.`,
    transport_info: 'Xe du lịch theo nhóm.',
    accommodation_info: item.slug === 'ha-long-du-thuyen'
      ? 'Nghỉ đêm trên du thuyền. Điều hành xác nhận bố trí cabin trước chuyến đi.'
      : 'Điều hành xác nhận nơi lưu trú và bố trí phòng trước chuyến đi.',
    customer_instructions: 'Có mặt trước giờ đón 30 phút. Mang giấy tờ cá nhân và hành lý gọn nhẹ.',
    notes: 'Lịch tham khảo. Xác nhận điểm hẹn, giờ tập trung và dịch vụ trước khi nhận khách.'
  };
}

const companyFields = {
  email: null,
  address: null,
  introduction: 'Hành Trình Travel giới thiệu các chuyến đi trong nước, từ phố cổ miền Trung đến vịnh Hạ Long và những ngày nghỉ ở cao nguyên. Xem lịch trình, chọn điểm đến và chuẩn bị chuyến đi theo nhịp của bạn.'
};

const categoryDescriptions = {
  'bien-dao': 'Hành trình ven biển, du ngoạn trên vịnh và những kỳ nghỉ trên đảo.',
  'di-san': 'Khám phá phố cổ, nghề thủ công và câu chuyện của các điểm đến.',
  'thien-nhien': 'Đi thuyền, dạo đường làng và khám phá cảnh quan cùng hướng dẫn viên.',
  'gia-dinh': 'Những chuyến đi có thời gian nghỉ, phù hợp với gia đình và nhóm bạn.'
};

const categoryKeys = {
  'Biển đảo & nghỉ dưỡng': 'bien-dao',
  'Văn hóa & di sản': 'di-san',
  'Thiên nhiên & khám phá': 'thien-nhien',
  'Nghỉ dưỡng & gia đình': 'gia-dinh'
};

module.exports = { articleFields, tourFields, scheduleFields, dayTitles, companyFields, categoryDescriptions, categoryKeys };
